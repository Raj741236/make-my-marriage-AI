import { useState } from "react";
import { Check, Flower2, ArrowLeft } from "lucide-react";
import { traditions } from "@/modules/wedding/schemas/wedding";
import { Button } from "@/components/ui/button";
import { ActionLink } from "@/components/ui/action-link";
import { ceremonyTemplates } from "./data/ceremony-templates";
import { blank, type Ceremony } from "./model";
import { secondary } from "./form";
const templates = Object.fromEntries(
  ceremonyTemplates
    .filter((t) => t.isActive)
    .map((t) => [t.traditionCode, t.ceremonies.map((c) => c.name)]),
) as Record<Tradition, string[]>;
type Tradition = keyof typeof traditions;
export function Picker({
  initial,
  events,
  add,
}: {
  initial: string;
  events: Ceremony[];
  add: (events: Ceremony[]) => void;
}) {
  const [choice, choose] = useState<Tradition>(
    Object.hasOwn(templates, initial)
      ? (initial as Tradition)
      : (Object.keys(templates)[0] as Tradition),
  );
  const [step, next] = useState(false);
  const [selected, select] = useState<string[]>([]);
  const available = templates[choice].filter(
    (name) =>
      !events.some(
        (e) => e.source === name || e.name.toLowerCase() === name.toLowerCase(),
      ),
  );
  return (
    <div className="space-y-6">
      <h1 className="type-headline-lg">
        {step
          ? traditions[choice] + " ceremonies"
          : "Choose a wedding tradition"}
      </h1>
      {!step ? (
        <>
          <p>
            Start with your wedding tradition. You can personalize each ceremony
            later.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(Object.keys(templates) as Tradition[]).map((code) => (
              <button
                key={code}
                aria-pressed={choice === code}
                className="text-left cursor-pointer p-6 border border-border rounded-2xl bg-card aria-pressed:border-primary aria-pressed:bg-accent/25 hover:border-primary"
                onClick={() => choose(code)}
              >
                <span className="flex justify-between text-primary mb-4">
                  <Flower2 />
                  {choice === code && <Check />}
                </span>
                <strong className="text-xl font-heading">
                  {traditions[code]} Wedding
                </strong>
                <span className="block text-muted-foreground text-sm mt-2">
                  {templates[code].length} ceremonies ·{" "}
                  {templates[code].slice(0, 3).join(", ")}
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
            {templates[choice].map((name) => (
              <label
                key={name}
                className="flex items-center gap-3 bg-card p-5 border border-border rounded-xl has-checked:border-primary cursor-pointer"
              >
                <input
                  className="size-5 accent-primary shrink-0"
                  type="checkbox"
                  checked={selected.includes(name)}
                  disabled={!available.includes(name)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, name]
                        : selected.filter((n) => n !== name),
                    )
                  }
                />
                {name}
                {!available.includes(name) && <small>Already added</small>}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            <Button
              disabled={!selected.length}
              onClick={() =>
                add(
                  selected.map((name) => ({
                    ...blank(name),
                    source: name,
                    id: crypto.randomUUID(),
                  })),
                )
              }
            >
              Add {selected.length} {selected.length === 1 ? "draft" : "drafts"}
            </Button>
            <ActionLink href="/events/new" variant="outline">
              Add custom ceremony
            </ActionLink>
          </div>
        </>
      )}
    </div>
  );
}
