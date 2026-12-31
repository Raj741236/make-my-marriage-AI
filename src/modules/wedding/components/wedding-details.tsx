import { useFormContext } from "react-hook-form";
import {
  Flower2,
  Sun,
  Clock,
  Church,
  Landmark,
  Moon,
  Flame,
  Check,
} from "lucide-react";
import { FormField, FieldError } from "@/components/ui/form-field";
import { states, traditions, type Wedding } from "../schemas/wedding";
import { Intro } from "./panel";
const icons = {
  telugu: Landmark,
  kannada: Flower2,
  tamil: Sun,
  north_indian: Flame,
  muslim: Moon,
  christian: Church,
};
export function WeddingDetails() {
  const {
    register,
    formState: { errors },
  } = useFormContext<Wedding>();
  const stateError = errors.location?.state?.message;
  return (
    <>
      <Intro title="When and where is the celebration?">
        Share a few details so we can personalize your wedding plan.
      </Intro>
      <FormField
        id="date"
        type="date"
        label="Wedding date"
        {...register("weddingDate")}
        className="min-w-0"
        error={errors.weddingDate?.message}
      />
      <fieldset className="my-5">
        <legend className="type-title-md mb-3">Wedding location</legend>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            id="country"
            label="Country"
            readOnly
            {...register("location.country")}
            className="bg-muted"
          />
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="state" className="block type-label-lg">
              State / UT
            </label>
            <select
              id="state"
              className="w-full h-[50px] rounded-lg bg-card border border-muted-foreground/65 px-2 aria-invalid:border-destructive"
              aria-invalid={!!stateError}
              aria-describedby={stateError ? "state-error" : undefined}
              {...register("location.state")}
            >
              <option value="">Select</option>
              {states.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
            <FieldError id="state-error" message={stateError} />
          </div>
          <div className="col-span-2">
            <FormField
              id="city"
              label="City"
              placeholder="City"
              error={errors.location?.city?.message}
              {...register("location.city")}
            />
          </div>
        </div>
      </fieldset>
      <fieldset
        aria-describedby={
          errors.traditionCode ? "tradition-error" : "tradition-hint"
        }
      >
        <legend className="type-title-md mb-3">Wedding tradition</legend>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {Object.entries(traditions).map(([value, label]) => {
            const Icon = icons[value as keyof typeof icons];
            return (
              <label key={value} className="relative cursor-pointer">
                <input
                  type="radio"
                  className="peer sr-only"
                  {...register("traditionCode")}
                  value={value}
                />
                <span className="grid justify-items-center text-center gap-1 p-3 rounded-lg bg-card border border-border type-label-md hover:border-primary-container peer-checked:border-primary-container peer-checked:bg-accent/25 peer-checked:text-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                  <Icon aria-hidden size={21} className="text-secondary" />
                  {label}
                </span>
                <Check
                  aria-hidden
                  size={16}
                  className="absolute right-2 top-2 hidden peer-checked:block text-primary"
                />
              </label>
            );
          })}
        </div>
        <div className="mt-2">
          <FieldError
            id="tradition-error"
            message={errors.traditionCode?.message}
          />
        </div>
        <p id="tradition-hint" className="type-body-sm text-muted-foreground">
          We’ll suggest ceremonies based on your tradition. You can customize
          them later.
        </p>
      </fieldset>
      <p className="mt-5 flex items-center gap-2 type-body-sm">
        <Clock size={17} />
        Timezone: India Standard Time (IST)
      </p>
    </>
  );
}
