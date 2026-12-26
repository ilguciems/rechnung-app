"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/app/components/Button";
import { cardClass } from "@/app/components/surface";
import { useInviteAccept } from "@/hooks";

export default function InviteConfirm({ token }: { token: string }) {
  const router = useRouter();

  const acceptInvite = useInviteAccept(() => {
    router.push("/");
    router.refresh();
  });

  return (
    <div className="mx-auto max-w-md p-6">
      <div className={`${cardClass} text-center`}>
        <h1 className="text-xl font-semibold">Einladung zur Organisation</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          Möchten Sie der Organisation beitreten?
        </p>

        <Button
          type="button"
          loading={acceptInvite.isPending}
          onClick={() => acceptInvite.mutate(token)}
          className="mt-6"
        >
          Beitreten
        </Button>
      </div>
    </div>
  );
}
