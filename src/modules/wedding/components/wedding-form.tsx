"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormProvider, useForm, useFormContext } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { weddingSchema, type Wedding } from "../schemas/wedding";
import { Panel, Intro } from "./panel";
import { WeddingDetails } from "./wedding-details";

// Keep the draft only for the lifetime of the signed-in onboarding layout.
export function WeddingDraft({ children }: { children: React.ReactNode }) {
  const form = useForm<Wedding>({
    resolver: zodResolver(weddingSchema),
    defaultValues: {
      brideName: "",
      groomName: "",
      title: "",
      weddingDate: "",
      location: { country: "India", state: "", city: "" },
      timezone: "Asia/Kolkata",
      traditionCode: "",
    },
  });
  return <FormProvider {...form}>{children}</FormProvider>;
}

function CoupleDetails() {
  const {
    register,
    getValues,
    setValue,
    getFieldState,
    trigger,
    formState: { errors },
  } = useFormContext<Wedding>();
  // Step one uses trigger(), so RHF's post-submit revalidation hasn't started.
  function revalidate(field: "brideName" | "groomName" | "title") {
    if (errors[field]) void trigger(field);
  }
  function suggestTitle() {
    if (getFieldState("title").isDirty) return;
    const bride = getValues("brideName").trim();
    const groom = getValues("groomName").trim();
    setValue("title", bride && groom ? groom + " Weds " + bride : "", {
      shouldValidate: !!errors.title,
    });
  }
  return (
    <>
      <Intro title="Tell us about the two of you.">
        Let’s make this wedding space truly yours.
      </Intro>
      <div className="grid sm:grid-cols-2 gap-5">
        <FormField
          id="bride"
          label="Bride’s name"
          placeholder="Enter bride’s name"
          {...register("brideName", {
            onChange: () => {
              revalidate("brideName");
              suggestTitle();
            },
          })}
          error={errors.brideName?.message}
        />
        <FormField
          id="groom"
          label="Groom’s name"
          placeholder="Enter groom’s name"
          {...register("groomName", {
            onChange: () => {
              revalidate("groomName");
              suggestTitle();
            },
          })}
          error={errors.groomName?.message}
        />
      </div>
      <div className="mt-5">
        <FormField
          id="title"
          label="Wedding title"
          placeholder="e.g. Ramesh Weds Priya"
          {...register("title", { onChange: () => revalidate("title") })}
          error={errors.title?.message}
          hint="You can personalize this title anytime."
        />
      </div>
    </>
  );
}

export function WeddingForm() {
  const router = useRouter();
  const [details, setDetails] = useState(false);
  const {
    trigger,
    handleSubmit,
    formState: { isReady, isSubmitting },
  } = useFormContext<Wedding>();
  const progress = useRef<HTMLDivElement>(null);
  function changeStep(next: boolean) {
    setDetails(next);
    requestAnimationFrame(() => {
      progress.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  const back =
    "type-label-lg flex items-center justify-center min-h-12 gap-2 nav-link cursor-pointer";
  return (
    <Panel>
      <div className="mb-6" ref={progress} tabIndex={-1}>
        <div className="flex justify-between gap-2 type-label-md text-primary-container mb-3">
          <span>
            {details
              ? "Step 2 of 2 — Wedding details"
              : "Step 1 of 2 — Couple details"}
          </span>
          <span>{details ? "100%" : "50%"}</span>
        </div>
        <div className="h-1.5 bg-border/50 rounded-full">
          <div
            className={
              "h-full bg-primary-container rounded-full motion-safe:transition-all " +
              (details ? "w-full" : "w-1/2")
            }
          />
        </div>
      </div>
      <form
        method="post"
        noValidate
        onSubmit={
          details
            ? handleSubmit(() => router.push("/onboarding/success"))
            : async (event) => {
                event.preventDefault();
                if (
                  await trigger(["brideName", "groomName", "title"], {
                    shouldFocus: true,
                  })
                )
                  changeStep(true);
              }
        }
      >
        <noscript>Enable JavaScript to preview your wedding.</noscript>
        <fieldset disabled={!isReady} className="min-w-0">
          {details ? <WeddingDetails /> : <CoupleDetails />}
          {details && (
            <p className="mt-5 type-body-sm text-muted-foreground">
              Preview only. Your wedding won’t be saved yet.
            </p>
          )}
          <div className="mt-7 flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
            {details ? (
              <button
                className={back}
                type="button"
                onClick={() => changeStep(false)}
              >
                <ArrowLeft size={17} />
                Back
              </button>
            ) : (
              <Link className={back} href="/onboarding">
                <ArrowLeft size={17} />
                Back
              </Link>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {details ? "Preview my wedding" : "Continue"}
              <ArrowRight size={18} />
            </Button>
          </div>
        </fieldset>
      </form>
    </Panel>
  );
}
