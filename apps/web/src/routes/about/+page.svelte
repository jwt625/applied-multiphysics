<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the project is, its version and its source: the parts of README.md that matter to a visitor.
	import { resolve } from '$app/paths';
	import { NEWS_ABOVE, REPO_URL, type Inline } from '../../lib/about/readme';
	import GitHubMark from '../../lib/ui/GitHubMark.svelte';
	import Panel from '../../lib/news/Panel.svelte';
	import TopBar from '../../lib/ui/TopBar.svelte';
	import mark from '../../lib/ui/mark.svg?raw';
	let { data } = $props();
</script>

<svelte:head>
	<title>About | applied-multiphysics</title>
	<meta name="description" content="What applied-multiphysics is, what works and what does not yet, version, source code and license." />
</svelte:head>
{#snippet text(parts: Inline[])}{#each parts as p, i (i)}{#if p.href}<a href={p.href.startsWith('/') ? resolve(p.href as '/') : p.href}>{p.text}</a>{:else if p.style === 'code'}<code>{p.text}</code>{:else if p.style === 'bold'}<b>{p.text}</b>{:else}{p.text}{/if}{/each}{/snippet}
{#snippet body(blocks: typeof data.about.intro)}
	{#each blocks as b, i (i)}
		{#if b.kind === 'p'}<p>{@render text(b.text)}</p>
		{:else if b.kind === 'list'}<ul>{#each b.items as it, j (j)}<li>{@render text(it)}</li>{/each}</ul>
		{:else if b.kind === 'code'}<pre>{b.text}</pre>
		{:else}<table>
			<thead><tr>{#each b.head as c, j (j)}<th>{@render text(c)}</th>{/each}</tr></thead>
			<tbody>{#each b.rows as r, j (j)}<tr>{#each r as c, k (k)}<td>{@render text(c)}</td>{/each}</tr>{/each}</tbody>
		</table>{/if}
	{/each}
{/snippet}
<div class="page">
	<TopBar page="about" />
	<main>
		<div class="hero">
			<span class="logo" aria-hidden="true">{@html mark}</span>
			<div>
				<h1 class="title">applied-multiphysics</h1>
				<div class="meta">
					<span>Version {data.version}</span>
					{#if data.commit}<span>commit <a class="sha" href="{REPO_URL}/commit/{data.commit.sha}">{data.commit.sha.slice(0, 7)}</a>, {data.commit.date}</span>{/if}
					<span>Created by <a href="https://outside5sigma.com/" rel="noopener">Wentao Jiang</a></span>
					<a class="btn gh" href="https://github.com/jwt625/applied-multiphysics" rel="noopener"><GitHubMark />GitHub</a>
				</div>
			</div>
		</div>
		{@render body(data.about.intro)}
		<p class="dim">State of {data.about.date}</p>
		{#each data.about.sections as s (s.title)}
			{#if s.title === NEWS_ABOVE}<Panel />{/if}
			<h2 class="sect">{s.title}</h2>
			{@render body(s.blocks)}
		{/each}
	</main>
</div>

<style>
	.page { height: 100%; overflow-y: auto; }
	main { padding: 8px 12px 32px; max-width: 924px; }
	.hero { display: flex; align-items: center; gap: 16px; margin: 8px 0 12px; }
	.logo { flex: none; line-height: 0; }
	.logo :global(svg) { display: block; width: 64px; height: 64px; }
	main > .sect { margin: 24px 0 4px; }
	.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin: 8px 0 0; color: var(--ink-2); }
	.sha, code, pre { font-family: var(--mono); }
	.gh { gap: 6px; }
	p { margin: 4px 0; color: var(--ink-2); }
	p.dim { color: var(--ink-3); }
	ul { margin: 4px 0; padding-left: 18px; color: var(--ink-2); }
	li { margin: 2px 0; }
	pre { margin: 6px 0; padding: 8px; overflow-x: auto; background: var(--surface); border: 1px solid var(--line); }
	table { border-collapse: collapse; margin-top: 6px; }
	th { text-align: left; font-weight: normal; color: var(--ink-2); background: var(--surface-3); }
	td, th { padding: 3px 10px 3px 6px; vertical-align: top; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
	td:first-child { min-width: 110px; }
</style>
