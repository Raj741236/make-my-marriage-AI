import { ForgotPassword } from "@/modules/auth/components/forgot-password";
export const metadata = {
  title: "Forgot password | Make My Marriage",
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <ForgotPassword />;
}
