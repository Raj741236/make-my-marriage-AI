import { CircleCheck } from "lucide-react";
import { useInvitation } from "@/modules/team/components/invitation-context";
import { ActionLink } from "@/components/ui/action-link";

export function RegistrationSuccess() {
  const invited = useInvitation();
  return (
    <div className="space-y-5">
      <CircleCheck className="text-primary-container" size={42} />
      <h1
        tabIndex={-1}
        ref={(node) => {
          node?.focus();
        }}
        className="type-headline-md"
      >
        Welcome to Make My Marriage!
      </h1>
      <p>Your account has been created successfully.</p>
      <ActionLink
        className="w-full"
        href={invited ? "/login" : "/"}
        tabIndex={0}
      >
        {invited ? "Continue to login" : "Back to homepage"}
      </ActionLink>
    </div>
  );
}
