import { MessagesView, type NoniThread } from "@/components/ops/messages/MessagesView";
import { OpsShell } from "@/components/ops/OpsShell";

/* Dev preview of /ops/messages with sample threads. 404 in production through
   the /internal layout. ?n= sets how many. */
const NAMES = ["Elan Romo", "Maya Lopez", "Chris Tan", "Ava Reed", "Noah Kim", "Sam Ortiz", "Lena Park", "Theo Hale", "Iris Wu", "Omar Diaz"];
const thread = (name: string, i: number): NoniThread => {
  const first = name.split(" ")[0];
  const messages = [
    { id: `w-${i}`, fromNoni: true, body: `Hey ${first}, I'm Jake the CEO of Noni! We're excited to have you on, feel free to ask any questions here!`, at: "2026-12-07T15:00:00Z" },
    ...(i % 2 === 0 ? [{ id: `q-${i}`, fromNoni: false, body: "When do I get paid for my first post?", at: "2026-12-07T15:05:00Z" }] : []),
    ...(i === 0 ? Array.from({ length: 12 }, (_, k) => ({ id: `x-${k}`, fromNoni: k % 2 === 0, body: k % 2 === 0 ? "Every Friday, once the post is approved." : "And how do views get counted?", at: "2026-12-07T15:10:00Z" })) : []),
  ];
  const last = messages[messages.length - 1];
  return { creatorId: `c-${i}`, name, messages, lastAt: last.at, unread: last.fromNoni ? 0 : 1, waiting: !last.fromNoni };
};

export default async function OpsMessagesPreview({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <MessagesView threads={NAMES.slice(0, n ? Number(n) : 10).map(thread)} initial={null} />
    </OpsShell>
  );
}
