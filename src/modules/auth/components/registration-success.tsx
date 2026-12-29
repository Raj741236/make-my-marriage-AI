import { CircleCheck } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";

export function RegistrationSuccess() {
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
      <ActionLink className="w-full" href="/" tabIndex={0}>
        Back to homepage
      </ActionLink>
    </div>
  );
}
