export async function resolve(specifier, context, next) {
  if (specifier.startsWith("npm:@supabase/supabase-js")) {
    return { url: "data:text/javascript,export const createClient=()=>globalThis.__db", shortCircuit: true };
  }
  return next(specifier, context);
}
