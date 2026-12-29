"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

const link =
  "font-medium text-primary-container transition-colors hover:text-primary";

export function LoginForm() {
  const [preview, setPreview] = useState(false);

  return (
    <>
      <form
        method="post"
        noValidate
        className="mt-8 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          setPreview(true);
        }}
      >
        {/* Leave preview inputs unnamed so native submission cannot send credentials. */}
        <FormField
          id="email"
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="Enter your email address"
          required
        />
        <div>
          <FormField
            id="password"
            type="password"
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            required
          />
          <div className="mt-2 flex justify-end type-body-sm">
            <Link href="/forgot-password" tabIndex={0} className={link}>
              Forgot password?
            </Link>
          </div>
        </div>
        <div className="pt-1">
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
