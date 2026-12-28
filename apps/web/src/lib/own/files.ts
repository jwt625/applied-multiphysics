// SPDX-License-Identifier: GPL-3.0-or-later
// Own models as files and as links. A file is the YAML text of the model as it stands, comments included; a link holds
// the whole text after the "#", which a browser does not send to the server.
import { parseYaml, SCHEMA_ID } from '@amp/spec';
import { parseStrict } from '@amp/spec/yaml-edit';

/** Largest file that is opened, characters. The largest model of the library has about 60,000. */
export const FILE_MAX = 2_000_000;

/** Why this text cannot be opened as a model ('' = it can). A model with gaps or faults opens: they are listed there. */
export function notAModel(text: string): string {
	if (text.length > FILE_MAX) return 'the file is too large for a model';
	const y = parseYaml(text), i = y.issues[0];
	if (i) return `line ${i.line ?? 'N/A'}: ${i.message}`;
	const d = y.data as Record<string, unknown> | null;
	if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.schema !== 'string') return 'this is not a model file of this site';
	if (d.schema !== SCHEMA_ID) return /^amp-spec\//.test(d.schema) ? `the file has the model format ${d.schema}, this version of the site reads ${SCHEMA_ID}` : 'this is not a model file of this site';
	try { parseStrict(text); } catch (e) { return (e as Error).message; }
	return '';
}

export const fileName = (id: string): string => `${id.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'model'}.yaml`;

/** Hands a text to the visitor as a file. */
export function saveFile(name: string, text: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: 'application/yaml' })), a = document.createElement('a');
	a.href = url;
	a.download = name;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function encodeText(text: string): string {
	let s = '';
	for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeText(code: string): string {
	return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
}
