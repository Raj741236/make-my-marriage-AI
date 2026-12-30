"use client";
import { useState, type ComponentProps } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 type-body-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 shrink-0" size={16} />
      {message}
    </p>
  ) : null;
}

type FieldProps = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
  reserveErrorFor?: string;
  passwordVisibility?: {
    visible: boolean;
    onChange: (visible: boolean) => void;
  };
  hint?: string;
};
export function FormField({
  id,
  label,
  type = "text",
  error,
  reserveErrorFor,
  passwordVisibility,
  hint,
  className,
  ...input
}: FieldProps) {
  const [localVisible, setLocalVisible] = useState(false);
  const visible = passwordVisibility?.visible ?? localVisible;
  const setVisible = passwordVisibility?.onChange ?? setLocalVisible;
  const password = type === "password";
  const description = id + "-description";
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block type-label-lg">
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          type={password && visible ? "text" : type}
          spellCheck={password ? false : input.spellCheck}
          autoCorrect={password ? "off" : input.autoCorrect}
          autoCapitalize={password ? "none" : input.autoCapitalize}
          aria-invalid={!!error}
          aria-describedby={error || hint ? description : undefined}
          className={cn(
            "w-full h-[50px] bg-card rounded-lg border border-muted-foreground/65 px-4 placeholder:text-muted-foreground/85 focus:border-primary-container aria-invalid:border-destructive disabled:bg-muted",
            password && "pr-12",
            className,
          )}
        />
        {password && (
          <button
            type="button"
            className="absolute right-0 inset-y-0 w-12 grid place-items-center cursor-pointer rounded-lg text-muted-foreground hover:text-primary disabled:cursor-wait"
            aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
            aria-controls={id}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        )}
      </div>
      {reserveErrorFor && !hint ? (
        <div className="grid type-body-sm [&>*]:col-start-1 [&>*]:row-start-1">
          {/* Measure wrapping with the same icon width and gap as FieldError. */}
          <span
            aria-hidden="true"
            data-message={reserveErrorFor}
            className="invisible ml-[16px] pl-1.5 before:content-[attr(data-message)]"
          />
          <FieldError id={description} message={error} />
        </div>
      ) : error ? (
        <FieldError id={description} message={error} />
      ) : (
        hint && (
          <p id={description} className="type-body-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
