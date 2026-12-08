import { AuthForm } from "@/components/auth-form";
import { GOOGLE_ERROR_MESSAGES } from "@/lib/auth/google-rules";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const notice = error ? (GOOGLE_ERROR_MESSAGES[error] ?? "") : "";
  return <AuthForm mode="login" notice={notice} />;
}
