"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { emailLengthError } from "../schemas/account-fields";
import {
  loginSchema,
  passwordRequiredError,
  type LoginFields,
} from "../schemas/login";

const link =
  "font-medium text-primary-container transition-colors hover:text-primary";

export function LoginForm() {
  const [preview, setPreview] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isReady },
  } = useForm<LoginFields>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  return (
    <>
      <form
        method="post"
        noValidate
        className="mt-8"
        onChange={() => setPreview(false)}
        onSubmit={handleSubmit(
          () => setPreview(true),
          () => setPreview(false),
        )}
      >
        {/* Keep native submission disabled until React can handle the preview. */}
        <fieldset disabled={!isReady} className="min-w-0 space-y-1">
          <FormField
            id="email"
            type="email"
            label="Email address"
            autoComplete="email"
            placeholder="Enter your email address"
            required
            {...register("email")}
            error={errors.email?.message}
            reserveErrorFor={emailLengthError}
          />
          <div>
            <FormField
              id="password"
              type="password"
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              {...register("password")}
              error={errors.password?.message}
              reserveErrorFor={passwordRequiredError}
            />
            <div className="flex justify-end type-body-sm">
              <Link href="/forgot-password" tabIndex={0} className={link}>
                Forgot password?
              </Link>
            </div>
          </div>
          <div className="pt-5">
            <Button type="submit" className="w-full">
              Log in
            </Button>
            <p role="status" className="type-body-sm text-primary text-center">
              {preview && (
                <span className="mt-3 block">
                  This is a preview. Login isn’t available yet.
                </span>
              )}
            </p>
          </div>
        </fieldset>
      </form>
      <p className="mt-7 text-center type-body-sm text-muted-foreground">
        New to Make My Marriage?{" "}
        <Link href="/register" tabIndex={0} className={link}>
          Create an account
        </Link>
      </p>
    </>
  );
}
