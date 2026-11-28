import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ReasonDialog({
  trigger,
  title,
  withValue,
  initialValue,
  valueLabel = "New value",
  confirmLabel = "Save",
  onSubmit,
}: {
  trigger: React.ReactNode;
  title: string;
  withValue?: boolean;
  initialValue?: string;
  valueLabel?: string;
  confirmLabel?: string;
  onSubmit: (reason: string, value: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [value, setValue] = useState(initialValue ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setReason("");
          setValue(initialValue ?? "");
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {withValue && (
            <div className="space-y-1">
              <Label htmlFor="rv">{valueLabel}</Label>
              <Input id="rv" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="rr">Reason (recorded in the audit trail)</Label>
            <Textarea id="rr" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!reason.trim() || busy || (withValue && !value.trim())}
            onClick={async () => {
              setBusy(true);
              try {
                await onSubmit(reason.trim(), value.trim());
                setOpen(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
