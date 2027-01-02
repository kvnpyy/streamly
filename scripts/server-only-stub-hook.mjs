export async function initialize({ registerOpts }) {
  globalThis.__serverOnlyStubUrl = registerOpts?.data?.stubUrl;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only" && globalThis.__serverOnlyStubUrl) {
    return { url: globalThis.__serverOnlyStubUrl, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}