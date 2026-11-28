import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import UploadStudyForm from "./UploadStudyForm";

// The form owns its own scrolling body and fixed footer, so the submit button
// stays on screen at every size and the header never scrolls away.
export default function UploadStudyDialog({ open, onOpenChange, patients, onCreated, onOpenStudy }) {
  const isMobile = useIsMobile();
  const close = () => onOpenChange?.(false);
  const form = (
    <UploadStudyForm patients={patients} onCreated={onCreated} onClose={close} onOpenStudy={onOpenStudy} />
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          style={{
            background: "var(--as1-panel-bg)",
            borderColor: "var(--as1-hairline)",
            display: "flex",
            flexDirection: "column",
            maxHeight: "90vh",
          }}
        >
          <DrawerHeader style={{ padding: "12px 20px 0", flexShrink: 0 }}>
            <DrawerTitle style={{ fontSize: 16, color: "var(--as1-text)" }}>Upload imaging study</DrawerTitle>
          </DrawerHeader>
          {form}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        style={{
          background: "var(--as1-panel-bg)",
          border: "1px solid var(--as1-hairline)",
          color: "var(--as1-text)",
          display: "flex",
          flexDirection: "column",
          gap: 0,
          maxHeight: "90vh",
          maxWidth: 620,
          padding: 0,
          overflow: "hidden",
        }}
      >
        <DialogHeader style={{ padding: "18px 20px 0", flexShrink: 0 }}>
          <DialogTitle style={{ fontSize: 16 }}>Upload imaging study</DialogTitle>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}