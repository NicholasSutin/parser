import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  // Keep the LlamaCloud SDK out of the Turbopack bundle (it's a server-only Node
  // SDK); load it via Node's require at runtime instead.
  serverExternalPackages: ["@llamaindex/llama-cloud"],
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
