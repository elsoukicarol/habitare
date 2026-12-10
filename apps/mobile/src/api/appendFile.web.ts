export type UploadFile = { uri: string; name: string; type: string };

/**
 * Web: pickers hand back `blob:` or `data:` URIs, which `fetch` can read into
 * a Blob the browser's FormData understands. See appendFile.ts.
 */
export async function appendFile(form: FormData, field: string, file: UploadFile): Promise<void> {
  const blob = await (await fetch(file.uri)).blob();
  form.append(field, blob.type ? blob : new Blob([blob], { type: file.type }), file.name);
}
