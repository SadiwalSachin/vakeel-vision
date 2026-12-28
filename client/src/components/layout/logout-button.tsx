"use client";

import { LoaderCircle, LogOut } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLogout } from "@/hooks/use-auth";
import { useAuth } from "@/providers/auth-provider";

export function LogoutButton() {
  const { status } = useAuth();
  const { mutate: logout, isPending, isSuccess } = useLogout();

  if (status !== "authenticated") return null;

  const busy = isPending || isSuccess;

  return (
    <Button
      variant="outline"
      size="lg"
      disabled={busy}
      onClick={() =>
        logout(undefined, {
          // A full page load drops everything still held in memory.
          onSuccess: () => window.location.replace("/login"),
          onError: () =>
            toast.error("Couldn't log you out. Check your connection and try again."),
        })
      }
    >
      {busy ? <LoaderCircle className="animate-spin" /> : <LogOut />}
      {busy ? "Logging out…" : "Log out"}
    </Button>
  );
}
