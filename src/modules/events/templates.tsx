import { useState } from "react";
import { Check, Flower2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/ui/action-link";
import type { Template } from "./api/events";
import type { Selection } from "./schemas/event-api";
import type { Ceremony } from "./model";
import { secondary } from "./form";
export function Picker({
  initial,
  templates,
  pending,
  feedback,
  events,
  add,
}: {
  initial: string;
  events: Ceremony[];
  templates: Template[];
  pending: boolean;
  feedback: React.ReactNode;
  add: (selection: Selection) => void;
}) {
  const [choice, choose] = useState(initial);
  const [step, next] = useState(false);
  const [selected, select] = useState<string[]>([]);
  const template =
    templates.find((t) => t.traditionCode === choice) ?? templates[0];
  if (!template)
    return (
      <p>
        No templates available.{" "}
        <ActionLink href="/events/new">Add event</ActionLink>
      </p>
    );
  const available = template.ceremonies
    .map((c) => c.code)
    .filter((code) => !events.some((e) => e.source === code));
  const codes = selected.filter((code) => available.includes(code));
  return (
    <fieldset disabled={pending} className="min-w-0 space-y-6">
      <h1 className="type-headline-lg">
        {step ? template.name + " ceremonies" : "Choose a wedding tradition"}
      </h1>
      {!step ? (
        <>
          <p>
            Start with your wedding tradition. You can personalize each ceremony
            later.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map(({ traditionCode: code, name, ceremonies }) => (
              <button
                key={code}
                aria-pressed={template.traditionCode === code}
                className="text-left cursor-pointer p-6 border border-border rounded-2xl bg-card aria-pressed:border-primary aria-pressed:bg-accent/25 hover:border-primary"
                onClick={() => choose(code)}
              >
                <span className="flex justify-between text-primary mb-4">
                  <Flower2 />
                  {template.traditionCode === code && <Check />}
                </span>
                <strong className="text-xl font-heading">{name}</strong>
                <span className="block text-muted-foreground text-sm mt-2">
                  {ceremonies.length} ceremonies ·{" "}
                  {ceremonies
                    .slice(0, 3)
                    .map((c) => c.name)
                    .join(", ")}
                </span>
                {code === initial && (
                  <span className="mt-3 block text-primary text-sm">
                    From your wedding details
                  </span>
                )}
              </button>
            ))}
          </div>
          <Button
            onClick={() => {
              select(available);
              next(true);
            }}
          >
            Continue
          </Button>
        </>
      ) : (
        <>
          <div className="flex gap-4 flex-wrap">
            <button className={secondary} onClick={() => next(false)}>
              <ArrowLeft className="inline" size={18} /> Change tradition
            </button>
            <button className={secondary} onClick={() => select(available)}>
              Select all
            </button>
            <button className={secondary} onClick={() => select([])}>
              Deselect all
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {template.ceremonies.map(({ name, code }) => (
              <label
                key={code}
                className="flex items-center gap-3 bg-card p-5 border border-border rounded-xl has-checked:border-primary cursor-pointer"
              >
                <input
                  className="size-5 accent-primary shrink-0"
                  type="checkbox"
                  checked={selected.includes(code)}
                  disabled={!available.includes(code)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...codes, code]
                        : selected.filter((n) => n !== code),
                    )
                  }
                />
                {name}
                {!available.includes(code) && <small>Already added</small>}
              </label>
            ))}
          </div>
          {feedback}
          <div className="flex flex-wrap gap-4">
            <Button
              disabled={!codes.length}
              onClick={() =>
                add({
                  templateId: template.id,
                  templateVersion: template.version,
                  ceremonyCodes: codes,
                })
              }
            >
              {pending ? "Adding…" : "Add " + codes.length}{" "}
              {codes.length === 1 ? "draft" : "drafts"}
            </Button>
            <ActionLink href="/events/new" variant="outline">
              Add custom ceremony
            </ActionLink>
          </div>
        </>
      )}
    </fieldset>
  );
}
