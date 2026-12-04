import { useMemo } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { useStore } from '../../store';
import { renderDoc } from '../../export/render';
import { lintAccessibility, type A11yIssue } from '../../export/a11y';
import { cx, Help, inputCls } from '../ui';

export function A11yPanel() {
  const doc = useStore((s) => s.doc);
  const globals = useStore((s) => s.globals);
  const setValue = useStore((s) => s.setValue);
  const clearCommon = useStore((s) => s.clearCommon);

  const ariaLabel = doc.common.ariaLabel ?? '';

  const issues = useMemo(() => {
    const out = renderDoc(doc, { preview: false, includeState: false, globals });
    if (!out.html) return [];
    return lintAccessibility(out.html);
  }, [doc, globals]);

  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warn');
  const infos = issues.filter((i) => i.level === 'info');

  return (
    <div className="space-y-6 pt-4">
      <section aria-labelledby="a11y-landmark-heading">
        <div className="mb-2 flex items-center gap-1">
          <h3 id="a11y-landmark-heading" className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
            ARIA Landmark
          </h3>
          <Help side="left">
            Adds role=&quot;region&quot; and aria-label to the exported component so screen-reader users can jump directly to this section.
          </Help>
        </div>
        <label htmlFor="common-aria-label" className="mb-1.5 block text-xs font-medium text-zinc-700">
          Region aria-label
        </label>
        <div className="flex gap-1.5">
          <input
            id="common-aria-label"
            type="text"
            value={ariaLabel}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) clearCommon('ariaLabel');
              else setValue('common.ariaLabel', v);
            }}
            placeholder="e.g. SIAT Undergraduate Programs"
            className={inputCls}
          />
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">
          Leave empty to use the component&apos;s default label or heading.
        </p>
      </section>

      <section aria-labelledby="a11y-audit-heading">
        <div className="mb-3 flex items-center justify-between">
          <h3 id="a11y-audit-heading" className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
            WCAG 2.1 AA Audit
          </h3>
          <span
            className={cx(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
              errors.length
                ? 'bg-red-100 text-red-800'
                : warnings.length
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-800',
            )}
          >
            <ShieldCheck className="size-3" aria-hidden="true" />
            {errors.length
              ? `${errors.length} error${errors.length === 1 ? '' : 's'}`
              : warnings.length
                ? `${warnings.length} warning${warnings.length === 1 ? '' : 's'}`
                : 'No issues'}
          </span>
        </div>

        <div className="space-y-2" role="list" aria-label="Accessibility checks">
          {errors.length === 0 && warnings.length === 0 && infos.length === 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <div>
                <div className="font-semibold">All automated ARIA &amp; WCAG checks passed</div>
                <p className="mt-0.5 text-emerald-800">
                  Keyboard focus indicators, reduced motion, ARIA roles, and alt attributes are configured.
                </p>
              </div>
            </div>
          )}

          {issues.map((issue) => (
            <A11yRow key={issue.code} issue={issue} />
          ))}
        </div>
      </section>

      <section aria-labelledby="a11y-builtin-heading" className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600">
        <h3 id="a11y-builtin-heading" className="mb-1.5 text-[11px] font-semibold tracking-wide text-zinc-600 uppercase">
          Built-in safeguards
        </h3>
        <ul className="list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed">
          <li>Keyboard focus outline injected safely for AEM (<code className="text-zinc-800">:focus-visible</code>).</li>
          <li>Respects visitor <code className="text-zinc-800">prefers-reduced-motion</code> automatically.</li>
          <li>No <code className="text-zinc-800">&lt;h1&gt;</code> tags (preserves SFU page heading hierarchy).</li>
          <li>Readable without JavaScript if AEM scripts are blocked.</li>
        </ul>
      </section>
    </div>
  );
}

function A11yRow({ issue }: { issue: A11yIssue }) {
  const Icon = issue.level === 'error' ? AlertCircle : issue.level === 'warn' ? AlertTriangle : Info;
  return (
    <div
      role="listitem"
      className={cx(
        'rounded-lg px-3 py-2.5 text-xs leading-snug',
        issue.level === 'error'
          ? 'bg-red-50 text-red-900'
          : issue.level === 'warn'
            ? 'bg-amber-50 text-amber-950'
            : 'bg-zinc-100 text-zinc-700',
      )}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold">{issue.wcag}</span>
            <span className="font-medium">{issue.message}</span>
          </div>
          {issue.fix && <p className="mt-1 opacity-85">{issue.fix}</p>}
        </div>
      </div>
    </div>
  );
}
