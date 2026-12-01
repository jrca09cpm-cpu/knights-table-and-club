export function safeDestination(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return "/mi-cuenta";
  try {
    const url = new URL(value, "https://the-knights.local");
    if (
      url.origin !== "https://the-knights.local" ||
      ["/auth", "/reset-password"].includes(url.pathname)
    )
      return "/mi-cuenta";
    return url.pathname + url.search;
  } catch {
    return "/mi-cuenta";
  }
}
export function authError(message: string) {
  if (message.includes("Invalid login")) return "Correo o contraseña incorrectos.";
  if (message.includes("Email not confirmed")) return "Confirma tu correo antes de entrar.";
  if (message.includes("already registered"))
    return "Este correo ya tiene una cuenta. Inicia sesión.";
  if (/rate|too many|seconds/i.test(message))
    return "Espera un momento antes de intentarlo de nuevo.";
  if (/disabled|not allowed/i.test(message))
    return "El acceso por correo no está habilitado en el estudio.";
  return "No pudimos completar tu solicitud. Intenta de nuevo.";
}
