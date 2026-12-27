"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AUTH_FORM_CONTENT_TYPE, AUTH_LOGIN_API_PATH, HTTP_METHOD, HTTP_STATUS } from "@/constants";
import { sendBody } from "@/services";

export const useLogin = () => {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    if (typeof password !== "string") {
      setError("Enter your password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const body = new URLSearchParams({ password }).toString();
      const response = await sendBody(AUTH_LOGIN_API_PATH, HTTP_METHOD.post, body, AUTH_FORM_CONTENT_TYPE);
      if (response.status === HTTP_STATUS.unauthorized) {
        setError("Incorrect password. Please try again.");
      } else if (!response.ok) {
        setError("Unable to sign in. Please try again.");
      } else {
        router.push("/");
      }
    } catch {
      setError("Unable to sign in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };
  return { submit, loading, error };
};
