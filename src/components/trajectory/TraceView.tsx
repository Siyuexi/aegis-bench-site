import { clsx } from 'clsx';
import { Fragment, Suspense, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TraceAttribute, TraceSpan } from '../../api/types';
import { Loading } from '../../ui/content';
import { IconButton, Select } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { ChevronIcon, FitIcon } from '../../ui/icons';
import { Legend, LegendGroup, LegendRow } from '../../ui/legend';
import { DetailSplit, DropdownDetail } from '../../ui/split';
import { AtifFields } from './AtifStep';
import { StepRecord } from './StepRecord';
import { KIND_COLOURS, TICK_ROOM, attributeOf, extentOf, formatSpan, formatTick, kindsOf, ticksOf, traceRowsOf, type Window } from './trace';
import type { TrajectorySource } from './TrajectoryView';
import styles from './TraceView.module.css';

/** Where the browser keeps that the reader has seen the legend of a trace's kinds. */
export const TRACE_LEGEND_KEY = 'aegis.legend.trace';

/** The least share of the whole trace a dragged window keeps, so a click does not zoom into nothing. */
const LEAST_WINDOW = 0.005;

/** The overview strip's own drawing box, which the browser stretches to the strip, and the rows drawn in it. */
const OVERVIEW = { width: 1000, height: 48, stepTop: 34, stepHeight: 10, curveBase: 30, curveHeight: 26, inset: 1 };

/**
 * A run's trace, read when the reader turns to it, as a waterfall on one clock: an overview of the whole run with the
 * running total of an attribute the server lists, and below it every span as a tree, each a bar where it ran within
 * the stretch chosen in the overview. Kinds are coloured in the order the data gives them. A step opens as the
 * trajectory records it, a span inside it as the trace records the span. Selecting a span selects its step, and a step
 * selected elsewhere opens in the tree.
 */
export function TraceView({ source, selected, onSelect }: { source: TrajectorySource; selected: number | undefined; onSelect: (stepId: number | undefined) => void }) {
  const { t } = useTranslation();
  const { spans, attributes } = source.useTrace();
  const extent = useMemo(() => extentOf(spans), [spans]);
  const kinds = useMemo(() => kindsOf(spans), [spans]);
  const [attribute, setAttribute] = useState(attributes[0]?.key);
  const [view, setView] = useState<Window>(extent);
  const stepSpanId = (stepId: number | undefined) => spans.find(span => span.stepId === stepId && span.parentId === undefined)?.spanId;
  // Every step starts folded but the selected one; a step selected later opens and becomes the chosen span.
  const [folded, setFolded] = useState(() => new Set(spans.filter(span => span.parentId === undefined && span.stepId !== selected).map(span => span.spanId)));
  const [chosen, setChosen] = useState(() => stepSpanId(selected));
  const [followed, setFollowed] = useState(selected);
  if (selected !== followed) {
    setFollowed(selected);
    const own = stepSpanId(selected);
    if (own !== undefined && spans.find(span => span.spanId === chosen)?.stepId !== selected) {
      setChosen(own);
      setFolded(current => new Set([...current].filter(spanId => spanId !== own)));
    }
  }
  const axis = useRef<HTMLSpanElement>(null);
  const dropdown = useDetailLayout() === 'dropdown';
  const [axisWidth, setAxisWidth] = useState(0);
  useLayoutEffect(() => {
    const element = axis.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(() => setAxisWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  if (spans.length === 0) {
    return <p className="t-small c-muted">{t('runs.trace.untimed')}</p>;
  }
  const length = Math.max(1, view.to - view.from);
  const ticks = ticksOf(view, extent.from, Math.floor(axisWidth / TICK_ROOM));
  const colourOf = (kind: string) => `var(--data-cat-${(kinds.indexOf(kind) % KIND_COLOURS) + 1})`;
  const chosenSpan = spans.find(span => span.spanId === chosen);
  const chosenDetail = chosenSpan && (chosenSpan.parentId === undefined
    ? <Suspense fallback={<Loading />}><StepRecord source={source} stepId={chosenSpan.stepId} /></Suspense>
    : <AtifFields record={chosenSpan} />);
  const stepCount = spans.filter(span => span.parentId === undefined).length;
  return (
    <div className={styles.trace}>
      <div className={styles.toolbar}>
        {attribute !== undefined && (
          <Select label={t('runs.trace.attribute')} choices={attributes.map(({ key }) => ({ value: key, label: key }))} value={attribute} onChange={setAttribute} variant="quiet" />
        )}
        <IconButton label={t('runs.trace.fit')} variant="quiet" disabled={view.from === extent.from && view.to === extent.to} onClick={() => setView(extent)}>
          <FitIcon />
        </IconButton>
        <Legend storageKey={TRACE_LEGEND_KEY} className={styles.legend}>
          <LegendGroup caption={t('runs.trace.kinds')}>
            {kinds.map(kind => (
              <LegendRow key={kind} mark={<span className={styles.swatch} style={{ '--kind': colourOf(kind) } as CSSProperties} />}><span className="t-mono">{kind}</span></LegendRow>
            ))}
            <LegendRow mark={<span className={clsx(styles.swatch, styles.failed)} />}><span className="t-mono">error</span></LegendRow>
          </LegendGroup>
        </Legend>
      </div>
      <TraceOverview
        spans={spans} extent={extent} view={view} totals={attributes.find(({ key }) => key === attribute)} colourOf={colourOf} onView={setView}
        label={t('runs.trace.overview')}
      />
      <DetailSplit
        onClose={() => setChosen(undefined)}
        title={chosenSpan && (chosenSpan.parentId === undefined ? t('runs.stepOf', { step: chosenSpan.stepId, count: stepCount }) : chosenSpan.name)}
        detail={chosenDetail}
        list={(
          <div className={styles.table} role="table" aria-label={t('runs.display.trace')}>
            <div className={clsx(styles.row, styles.head, 't-mono c-faint')} role="row">
              <span role="columnheader">{t('runs.trace.span')}</span>
              <span ref={axis} className={styles.axis} role="columnheader">
                {ticks.offsets.map(tick => (
                  <span key={tick} className={styles.tick} style={{ '--at': (extent.from + tick - view.from) / length } as CSSProperties}>{formatTick(tick, ticks.step)}</span>
                ))}
              </span>
              <span className={styles.number} role="columnheader">{t('runs.trace.duration')}</span>
              <span className={styles.number} role="columnheader">{attribute}</span>
            </div>
            {traceRowsOf(spans, folded).map(({ span, depth, parent }) => {
              const start = Date.parse(span.start);
              const end = Date.parse(span.end);
              const value = attribute === undefined ? undefined : attributeOf(span, attribute);
              return (
                <Fragment key={span.spanId}>
                  <div
                    role="row" aria-selected={span.spanId === chosen}
                    className={clsx(styles.row, styles.span, span.stepId === selected && styles.inStep)}
                    data-status={span.status} style={{ '--depth': depth, '--kind': colourOf(span.kind) } as CSSProperties}
                  >
                    <span className={styles.name} role="cell">
                      {parent ? (
                        <button
                          type="button" className={styles.fold} aria-expanded={!folded.has(span.spanId)} aria-label={t('runs.trace.fold')}
                          onClick={() => setFolded(current => (current.has(span.spanId) ? new Set([...current].filter(spanId => spanId !== span.spanId)) : new Set([...current, span.spanId])))}
                        >
                          <ChevronIcon />
                        </button>
                      ) : <span className={styles.fold} />}
                      <button type="button" className={clsx(styles.label, 't-mono')} onClick={() => { setChosen(span.spanId === chosen ? undefined : span.spanId); onSelect(span.stepId); }}>
                        {depth === 0 && <span className="c-faint">{span.stepId}</span>}
                        {span.name}
                      </button>
                    </span>
                    <span className={styles.track} role="cell">
                      <span className={styles.bar} style={{ '--from': (start - view.from) / length, '--share': (end - start) / length } as CSSProperties} />
                    </span>
                    <span className={clsx(styles.number, 't-mono')} role="cell">{formatSpan(end - start)}</span>
                    <span className={clsx(styles.number, 't-mono', value === undefined && 'c-faint')} role="cell">{value?.toLocaleString() ?? '–'}</span>
                  </div>
                  {span.spanId === chosen && dropdown && <div role="row"><DropdownDetail>{chosenDetail}</DropdownDetail></div>}
                </Fragment>
              );
            })}
          </div>
        )}
      />
    </div>
  );
}

/**
 * The whole run in a strip: a mark for each step's span, the running total of the attribute in view, and the window
 * the waterfall shows. Dragging across the strip chooses a new window.
 */
export function TraceOverview({ spans, extent, view, totals, colourOf, onView, label }: {
  spans: TraceSpan[]; extent: Window; view: Window; totals: TraceAttribute | undefined; colourOf: (kind: string) => string;
  onView: (view: Window) => void; label: string;
}) {
  const [drag, setDrag] = useState<{ anchor: number; at: number }>();
  const length = Math.max(1, extent.to - extent.from);
  const x = (time: number) => ((time - extent.from) / length) * OVERVIEW.width;
  const timeAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return extent.from + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * length;
  };
  const points = totals?.totals ?? [];
  const most = points.at(-1)?.total ?? 0;
  const shown = drag ? { from: Math.min(drag.anchor, drag.at), to: Math.max(drag.anchor, drag.at) } : view;
  return (
    <svg
      className={styles.overview} viewBox={`0 0 ${OVERVIEW.width} ${OVERVIEW.height}`} preserveAspectRatio="none" role="img" aria-label={label}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const time = timeAt(event);
        setDrag({ anchor: time, at: time });
      }}
      onPointerMove={event => drag && setDrag({ ...drag, at: timeAt(event) })}
      onPointerUp={() => {
        if (drag && Math.abs(drag.at - drag.anchor) > length * LEAST_WINDOW) {
          onView({ from: Math.min(drag.anchor, drag.at), to: Math.max(drag.anchor, drag.at) });
        }
        setDrag(undefined);
      }}
      onPointerCancel={() => setDrag(undefined)}
    >
      {spans.filter(span => span.parentId === undefined).map(span => (
        <rect
          key={span.spanId} x={x(Date.parse(span.start))} y={OVERVIEW.stepTop} height={OVERVIEW.stepHeight}
          width={Math.max(1, x(Date.parse(span.end)) - x(Date.parse(span.start)) - 1)} style={{ fill: colourOf(span.kind) }}
        />
      ))}
      {most > 0 && (
        <polyline
          className={styles.total}
          points={[`${x(extent.from)},${OVERVIEW.curveBase}`, ...points.map(point => `${x(Date.parse(point.at))},${OVERVIEW.curveBase - (point.total / most) * OVERVIEW.curveHeight}`)].join(' ')}
        />
      )}
      <rect className={styles.window} x={x(shown.from)} y={OVERVIEW.inset} width={Math.max(1, x(shown.to) - x(shown.from))} height={OVERVIEW.height - 2 * OVERVIEW.inset} />
    </svg>
  );
}
