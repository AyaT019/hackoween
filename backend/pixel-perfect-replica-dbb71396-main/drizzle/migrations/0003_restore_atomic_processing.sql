ALTER TABLE public.extracted_fields ADD COLUMN superseded boolean NOT NULL DEFAULT false;
ALTER TABLE public.documents ADD COLUMN processing_token uuid;
CREATE FUNCTION public.complete_policy_ingestion(_document uuid,_hash text,_model text,_chunks jsonb,_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.knowledge_documents WHERE id=_document AND approval_status='draft' AND processing_status='processing') THEN RAISE EXCEPTION 'Policy ingestion claim is no longer valid'; END IF;
 DELETE FROM public.knowledge_chunks WHERE document_id=_document;
 INSERT INTO public.knowledge_chunks(document_id,ordinal,section,page,page_end,content,content_hash,embedding) SELECT _document,(x->>'ordinal')::integer,x->>'section',(x->>'page')::integer,(x->>'page_end')::integer,x->>'content',x->>'content_hash',(x->>'embedding')::extensions.vector FROM jsonb_array_elements(_chunks) x;
 UPDATE public.knowledge_documents SET sha256=_hash,embedding_model=_model,processing_status='indexed',chunk_count=jsonb_array_length(_chunks),error=NULL WHERE id=_document;
 INSERT INTO public.audit_events(actor_id,event_type,details) VALUES(_actor,'policy.indexed',jsonb_build_object('document_id',_document,'chunks',jsonb_array_length(_chunks)));
 END; $$;
REVOKE ALL ON FUNCTION public.complete_policy_ingestion(uuid,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.complete_policy_ingestion(uuid,text,text,jsonb,uuid) TO service_role;
CREATE FUNCTION public.complete_document_extraction(_document uuid,_token uuid,_fields jsonb,_metadata jsonb,_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE d public.documents; BEGIN SELECT * INTO d FROM public.documents WHERE id=_document FOR UPDATE;
 IF d.processing_token IS DISTINCT FROM _token OR d.is_medical THEN RAISE EXCEPTION 'Extraction claim invalid or medical document'; END IF;
 UPDATE public.extracted_fields SET superseded=true WHERE document_id=_document AND source='ai' AND verification_status='unverified' AND NOT superseded;
 INSERT INTO public.extracted_fields(investigation_id,document_id,field_key,field_group,value,original_value,page,confidence,source,is_medical) SELECT d.investigation_id,d.id,x->>'field_key',x->>'field_group',x->>'value',x->>'value',(x->>'page')::integer,(x->>'confidence')::numeric,'ai',false FROM jsonb_array_elements(_fields) x WHERE NOT EXISTS(SELECT 1 FROM public.extracted_fields f WHERE f.document_id=d.id AND f.field_key=x->>'field_key' AND NOT f.superseded AND(f.source='manual' OR f.verification_status IN('confirmed','corrected')));
 UPDATE public.documents SET status=_metadata->>'status',classified_type=_metadata->>'classified_type',classification_confidence=(_metadata->>'classification_confidence')::numeric,page_count=(_metadata->>'page_count')::integer,processing_mode=_metadata->>'processing_mode',processed_sha256=_metadata->>'hash',processed_at=now(),analysis=_metadata->'analysis',processing_token=NULL WHERE id=d.id;
 INSERT INTO public.audit_events(investigation_id,actor_id,event_type,details) VALUES(d.investigation_id,_actor,'document.processed',jsonb_build_object('document_id',d.id,'fields',jsonb_array_length(_fields),'status',_metadata->>'status'));
 END; $$;
REVOKE ALL ON FUNCTION public.complete_document_extraction(uuid,uuid,jsonb,jsonb,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.complete_document_extraction(uuid,uuid,jsonb,jsonb,uuid) TO service_role;
CREATE FUNCTION public.claim_analysis(_investigation uuid,_run uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.investigations WHERE id=_investigation AND id IN(SELECT public.accessible_investigation_ids())) THEN RAISE EXCEPTION 'Access denied'; END IF;
 UPDATE public.investigations SET analysis_status='running',status='processing',active_run_id=_run WHERE id=_investigation AND status<>'completed' AND analysis_status<>'running';
 IF NOT FOUND THEN RAISE EXCEPTION 'Analysis is already running or investigation is completed'; END IF;
 INSERT INTO public.audit_events(investigation_id,actor_id,event_type,details) VALUES(_investigation,auth.uid(),'analysis.started',jsonb_build_object('run_id',_run)); END; $$;
REVOKE ALL ON FUNCTION public.claim_analysis(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.claim_analysis(uuid,uuid) TO authenticated;
CREATE FUNCTION public.publish_analysis(_investigation uuid,_run uuid,_ok boolean,_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM 1 FROM public.investigations WHERE id=_investigation AND active_run_id=_run FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Analysis claim was superseded'; END IF;
 IF _ok THEN
 UPDATE public.verification_checks SET superseded=true WHERE investigation_id=_investigation AND run_id<>_run AND NOT superseded;
 UPDATE public.verification_findings SET superseded=true WHERE investigation_id=_investigation AND run_id IS DISTINCT FROM _run AND source<>'manual' AND NOT superseded;
 UPDATE public.verification_checks SET superseded=false WHERE investigation_id=_investigation AND run_id=_run;
 UPDATE public.verification_findings SET superseded=false WHERE investigation_id=_investigation AND run_id=_run;
 END IF;
 UPDATE public.investigations SET status='awaiting_review',analysis_status=CASE WHEN _ok THEN 'completed' ELSE 'partial' END,last_analysis_at=CASE WHEN _ok THEN now() ELSE last_analysis_at END,active_run_id=NULL,updated_at=now() WHERE id=_investigation;
 INSERT INTO public.audit_events(investigation_id,actor_id,event_type,details) VALUES(_investigation,_actor,'analysis.finished',jsonb_build_object('run_id',_run,'published',_ok)); END; $$;
REVOKE ALL ON FUNCTION public.publish_analysis(uuid,uuid,boolean,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.publish_analysis(uuid,uuid,boolean,uuid) TO service_role;
CREATE FUNCTION public.replace_case_document(_original uuid,_replacement uuid,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE a public.documents; b public.documents; BEGIN
 IF length(trim(_reason))<3 THEN RAISE EXCEPTION 'A replacement reason is required'; END IF;
 SELECT * INTO a FROM public.documents WHERE id=_original FOR UPDATE; SELECT * INTO b FROM public.documents WHERE id=_replacement FOR UPDATE;
 IF a.id IS NULL OR b.id IS NULL OR a.id=b.id OR a.investigation_id<>b.investigation_id OR a.replaced_by IS NOT NULL OR b.replaced_by IS NOT NULL OR a.is_medical<>b.is_medical THEN RAISE EXCEPTION 'Invalid replacement chain'; END IF;
 IF a.investigation_id NOT IN(SELECT public.accessible_investigation_ids()) OR(a.is_medical AND NOT public.can_see_medical_for(a.investigation_id)) THEN RAISE EXCEPTION 'Access denied'; END IF;
 IF EXISTS(SELECT 1 FROM public.investigations WHERE id=a.investigation_id AND status='completed') THEN RAISE EXCEPTION 'Reopen the investigation first'; END IF;
 INSERT INTO public.document_replacements(investigation_id,original_document_id,new_document_id,original_file,new_file,replaced_by_user,reason,affected_checks) VALUES(a.investigation_id,a.id,b.id,a.file_name,b.file_name,auth.uid(),_reason,coalesce((SELECT jsonb_agg(check_key) FROM public.verification_checks WHERE investigation_id=a.investigation_id AND NOT superseded),'[]'));
 UPDATE public.documents SET previous_version_id=a.id,version=a.version+1 WHERE id=b.id;
 UPDATE public.documents SET replaced_by=b.id WHERE id=a.id;
 INSERT INTO public.audit_events(investigation_id,actor_id,event_type,details) VALUES(a.investigation_id,auth.uid(),'document.replaced',jsonb_build_object('document_id',a.id,'replacement_id',b.id,'reason',_reason)); END; $$;
REVOKE ALL ON FUNCTION public.replace_case_document(uuid,uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.replace_case_document(uuid,uuid,text) TO authenticated;
CREATE FUNCTION public.guard_replacement_link() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.replaced_by IS DISTINCT FROM OLD.replaced_by AND NOT EXISTS(SELECT 1 FROM public.document_replacements r WHERE r.original_document_id=OLD.id AND r.new_document_id=NEW.replaced_by AND r.investigation_id=OLD.investigation_id) THEN RAISE EXCEPTION 'Record a replacement reason before changing original evidence'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER guard_replacement_link BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.guard_replacement_link();
REVOKE INSERT ON public.document_replacements FROM authenticated;
REVOKE UPDATE ON public.verification_findings FROM authenticated; GRANT UPDATE(status) ON public.verification_findings TO authenticated;
CREATE FUNCTION public.guard_resolution_link() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.verification_findings f WHERE f.id=NEW.finding_id AND f.investigation_id=NEW.investigation_id) THEN RAISE EXCEPTION 'Resolution belongs to another investigation'; END IF; IF length(trim(NEW.reason))<3 THEN RAISE EXCEPTION 'Resolution reason required'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER guard_resolution_link BEFORE INSERT ON public.finding_resolutions FOR EACH ROW EXECUTE FUNCTION public.guard_resolution_link();