import { ResetPassword } from "@/modules/auth/components/reset-password";
export const metadata = {
  title: "Reset password | Make My Marriage",
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <ResetPassword />;
}
