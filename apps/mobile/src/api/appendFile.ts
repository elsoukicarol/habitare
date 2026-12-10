export type UploadFile = { uri: string; name: string; type: string };

/**
 * Appends a picked file to a multipart form. React Native's FormData accepts a
 * `{ uri, name, type }` file-like object and streams the file itself; the TS
 * typings only know `string | Blob`, hence the cast. appendFile.web.ts reads
 * the URI into a real Blob instead, because a browser would stringify this
 * object to "[object Object]".
 */
export async function appendFile(form: FormData, field: string, file: UploadFile): Promise<void> {
  form.append(field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
}
