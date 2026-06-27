import type { MDXComponents } from "mdx/types";

const components: MDXComponents = {
  h2: ({ children }) => (
    <h2 className="text-3xl md:text-4xl font-heading font-bold tracking-tighter text-center mb-4">
      {children}
    </h2>
  ),
  p: ({ children }) => (
    <p className="text-muted-foreground text-center max-w-lg mx-auto mb-16">
      {children}
    </p>
  ),
};

export function useMDXComponents(): MDXComponents {
  return components;
}
