import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/files/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { serveStoredFile } = await import("@/lib/file-route.server");
        return serveStoredFile(params.id);
      },
    },
  },
});
