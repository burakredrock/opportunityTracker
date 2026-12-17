import type { Metadata } from "next";
import { AuthPreview } from "@/components/auth-preview";
export const metadata: Metadata = { title: "Sign in" };
export default function Page() {
  return <AuthPreview mode="login" />;
}
