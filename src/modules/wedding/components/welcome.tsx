"use client";
import { useRef } from "react";
import {
  ArrowRight,
  ChevronRight,
  Heart,
  Info,
  MailCheck,
  X,
} from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { Button } from "@/components/ui/button";
import { Panel, Intro } from "./panel";

export function Welcome() {
  const help = useRef<HTMLDialogElement>(null);
  return (
    <Panel>
      <Intro title="Let's start planning your wedding.">
        Create your wedding space or join your family to plan your special day
        together.
      </Intro>
      <section className="bg-card border border-primary-container/30 p-5 sm:p-6 rounded-xl shadow-sm">
        <div className="flex gap-4 mb-5">
          <Heart
            aria-hidden
            className="size-11 p-2.5 rounded-lg bg-accent/40 text-primary-container shrink-0"
          />
          <div>
            <h2 className="type-title-md mb-1">Create a wedding</h2>
            <p className="type-body-sm text-muted-foreground">
              Start planning your big day and bring everything together in one
              place.
            </p>
          </div>
        </div>
        <ActionLink href="/onboarding/create" className="w-full gap-2">
          Create my wedding <ArrowRight size={18} />
        </ActionLink>
      </section>
      <section className="mt-4 flex gap-4 border border-border rounded-xl p-5 sm:p-6 bg-card/60">
        <MailCheck
          aria-hidden
          className="size-11 p-2.5 rounded-lg bg-muted text-secondary shrink-0"
        />
        <div>
          <h2 className="type-title-md mb-1">Join a wedding</h2>
          <p className="type-body-sm text-muted-foreground">
            Already invited by your partner or family? Open your invitation link
            to get started.
          </p>
          <button
            className="nav-link flex items-center gap-1 mt-2 min-h-10 text-primary-container cursor-pointer type-label-lg"
            onClick={() => help.current?.showModal()}
          >
            How to join <ChevronRight size={16} />
          </button>
        </div>
      </section>
      <p className="flex gap-2 mt-5 type-body-sm text-muted-foreground">
        <Info size={17} className="shrink-0 mt-0.5" />
        Each account can belong to one wedding workspace at a time.
      </p>
      <dialog
        ref={help}
        aria-labelledby="join-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-6 text-foreground bg-card backdrop:bg-black/45"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="join-title" className="type-headline-sm">
            How to join a wedding
          </h2>
          <button
            className="cursor-pointer p-2"
            aria-label="Close"
            onClick={() => help.current?.close()}
          >
            <X />
          </button>
        </div>
        <p className="my-4">
          When invitations are available, ask a wedding administrator to send
          you a private link. Open it and sign in with the invited email
          address.
        </p>
        <p className="text-muted-foreground">
          Partners join as administrators. Family members need an
          administrator’s approval.
        </p>
        <Button className="mt-6 w-full" onClick={() => help.current?.close()}>
          Got it
        </Button>
      </dialog>
    </Panel>
  );
}
