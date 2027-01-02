import { Events } from "@/modules/events/events";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return <Events path={(await params).path ?? []} />;
}
