import type { MDXProps } from "mdx/types";

interface Step {
  step: string;
  title: string;
  description: string;
}

export const steps: Step[];

declare function MDXContent(props: MDXProps): JSX.Element;
export default MDXContent;
