<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Attribution: every source of the collected values with its licence, by licence group.
	import { resolve } from '$app/paths';
	import TopBar from '../../../lib/ui/TopBar.svelte';
	import { slug } from '../../../lib/atlas/licences';
	let { data } = $props();
	const parts = (s: string) => s.split(/(https?:\/\/[^\s,)]+[^\s,).])/);
	const section = (name: string) => data.licences?.sections.find((s) => s.id === slug(name) || s.id.startsWith(slug(name.split(' database')[0]!)))?.id;
</script>

<svelte:head><title>Sources and licences | Materials | applied-multiphysics</title></svelte:head>
{#snippet text(s: string)}{#each parts(s) as p, i (i)}{#if i % 2}<a href={p}>{p.replace('https://', '')}</a>{:else}{p}{/if}{/each}{/snippet}
<div class="page">
	<TopBar page="materials" />
	<main>
		<h1 class="title">Sources and licences</h1>
		{#if data.licences}
			{#each data.licences.intro as p, i (i)}<p>{@render text(p)}</p>{/each}
			<table>
				<tbody>{#each data.licences.groups as g, i (i)}<tr>{#each g as c, j (j)}{#if i === 0}<th class:num={j === 1 || j === 2}>{c}</th>{:else}<td class:num={j === 1 || j === 2}>{#if j === 0 && section(c)}<a href="#{section(c)}">{c}</a>{:else}{c}{/if}</td>{/if}{/each}</tr>{/each}</tbody>
			</table>
			{#each data.licences.sections as s (s.id)}
				<h2 class="sect" id={s.id}>{s.title}</h2>
				{#each s.text as p, i (i)}<p>{@render text(p)}</p>{/each}
				<div class="scroll"><table>
					<thead><tr><th>Source</th><th>Material</th><th class="num">Values</th>{#if s.head.length > 4}<th>Licence or notice</th>{/if}</tr></thead>
					<tbody>{#each s.rows as r, i (i)}<tr>
						<td>{#if r.url}<a href={r.url} rel="noopener noreferrer">{r.source}</a>{:else}{r.source}{/if}</td>
						<td>{#each r.pages as p, j (p)}{j ? ', ' : ''}<a href={resolve('/materials/[id]', { id: p })}>{data.names[p]}</a>{/each}</td>
						<td class="num">{r.rows}</td>{#if s.head.length > 4}<td>{r.licence}</td>{/if}
					</tr>{/each}</tbody>
				</table></div>
			{/each}
		{/if}
	</main>
</div>

<style>
	.page { height: 100%; overflow-y: auto; }
	main { padding: 8px 12px 32px; max-width: 1280px; }
	main > .title { margin: 6px 0; }
	main > .sect { margin: 28px 0 4px; }
	p { margin: 4px 0; color: var(--ink-2); max-width: 900px; }
	.scroll { overflow-x: auto; }
	table { border-collapse: collapse; margin-top: 6px; }
	th { text-align: left; font-weight: normal; color: var(--ink-2); background: var(--surface-3); }
	td, th { padding: 2px 10px 2px 6px; vertical-align: top; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; min-width: 60px; }
	.num { text-align: right; font-family: var(--mono); }
</style>
