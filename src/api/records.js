import { queryRecords, uploadStudyFile } from "@/lib/server-fns";
import { ENTITY_NAMES, fileIdFromUri } from "@/lib/records-shared";

function compact(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function entity(name) {
  return {
    list: (sort, limit) => queryRecords({ data: compact({ entity: name, op: "list", sort, limit }) }),
    filter: (query, sort, limit) => queryRecords({ data: compact({ entity: name, op: "filter", query, sort, limit }) }),
    get: (id) => queryRecords({ data: { entity: name, op: "get", id } }),
    create: (data) => queryRecords({ data: { entity: name, op: "create", data } }),
    update: (id, data) => queryRecords({ data: { entity: name, op: "update", id, data } }),
    delete: (id) => queryRecords({ data: { entity: name, op: "delete", id } }),
  };
}

// Browser access to the local store. The shape matches the calls the pages
// already make: list, filter, get, create, update, and file upload.
export const records = {
  entities: Object.fromEntries(ENTITY_NAMES.map((name) => [name, entity(name)])),
  integrations: {
    Core: {
      async UploadPrivateFile({ file }) {
        const body = new FormData();
        body.set("file", file);
        return uploadStudyFile({ data: body });
      },
      async CreateFileSignedUrl({ file_uri }) {
        const id = fileIdFromUri(file_uri);
        if (!id) throw new Error("Stored file was not found.");
        return { signed_url: `/api/files/${id}` };
      },
    },
  },
};
