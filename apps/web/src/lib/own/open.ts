// SPDX-License-Identifier: GPL-3.0-or-later
// Opens a model of the visitor, or one carried by a link, as a session of the workbench that is saved from then on.
import { createOpLog, type Registry } from '@amp/spec';
import { Session } from '../workbench/session.svelte';
import { ModelState } from '../state/model.svelte';
import { decodeText, notAModel } from './files';
import { loadCaseFor } from '../cases';
import { diffPatch } from '../state/diff';
import { newModelText } from '../state/new-model';
import { defaultModel, FIRST_PICKS } from '../state/setup';
import { own } from './store.svelte';

export type Opened = { session: Session; stop: () => void } | { reason: string; raw?: string };

/** a copy of an example keeps the reference case that fills its missing values */
async function over(model: ModelState): Promise<Session> {
	const s = Session.of(model);
	s.caseInfo = await loadCaseFor(String((model.data as { id?: unknown } | null)?.id ?? ''), model.text).catch(() => null);
	return s;
}

export async function openOwn(id: string, reg: Registry): Promise<Opened> {
	const r = own.models.open(id);
	if (r.state === 'missing') return { reason: own.models.blocked ? 'This browser does not let the site keep models.' : 'This browser has no model of yours under this address. It was deleted, or it was made in another browser.' };
	if (r.state !== 'ok') return { reason: `${r.reason.charAt(0).toUpperCase()}${r.reason.slice(1)}.`, raw: r.raw };
	const { record } = r, { model, undo } = await ModelState.reopen(id, record.text, record.log, reg);
	return { session: await over(model), stop: own.attach(model, { id, rev: record.rev, undo: undo || !record.log }) };
}

/** A model in the address: kept as one of the visitor's own from the first change on. */
export async function openCarried(code: string, reg: Registry): Promise<Opened> {
	let text: string;
	try { text = decodeText(code); } catch { return { reason: 'The link is not complete.' }; }
	const no = notAModel(text);
	if (no) return { reason: `The link holds no model that can be opened: ${no}.`, raw: text };
	const model = await ModelState.open('shared', text, reg);
	return { session: await over(model), stop: own.attach(model, { id: '', rev: 0 }) };
}

/** The first model of the start page: a complete one with example values, kept from the first change on. */
export async function openStart(reg: Registry): Promise<Opened> {
	const log = await createOpLog(newModelText(FIRST_PICKS.space, ''), { registry: reg });
	await log.apply(diffPatch(log.data, defaultModel(FIRST_PICKS, reg)), { actor: 'user' });
	const model = await ModelState.open('start', log.text, reg);
	return { session: Session.of(model), stop: own.attach(model, { id: '', rev: 0 }) };
}
