"use client";

import { useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeleteDocument } from "@/hooks/use-documents";
import { getErrorMessage } from "@/lib/utils";

export function DeleteDocumentButton({
  id,
  filename,
}: {
  id: number;
  filename: string;
}) {
  const [open, setOpen] = useState(false);
  const { mutate: deleteDocument, isPending } = useDeleteDocument();

  function confirmDelete() {
    deleteDocument(id, {
      onSuccess: () => {
        setOpen(false);
        toast.success("Document deleted.");
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Delete ${filename}`}
        title="Delete"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="h-5 w-5" />
      </button>

      <Dialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this document?</DialogTitle>
            <DialogDescription className="break-words">
              &ldquo;{filename}&rdquo; will be permanently deleted. This
              can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="lg"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="lg"
              disabled={isPending}
              onClick={confirmDelete}
            >
              {isPending && <LoaderCircle className="animate-spin" />}
              {isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
