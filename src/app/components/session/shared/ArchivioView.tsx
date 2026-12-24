import React, { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import type { EditorView } from '@tiptap/pm/view';
import { usePortalContainer } from '../../ui/portal-container';
import { placeFloatingNoteUI } from './noteFloatingPosition';
import {
  ArrowDownIcon as ArrowDown,
  ArrowLeftIcon as ArrowLeft,
  ArrowRightIcon as ArrowRight,
  ArrowUpIcon as ArrowUp,
  ClipboardIcon as Clipboard,
  CopyIcon as Copy,
  GearIcon as Cog,
  DiceFiveIcon as Dices,
  EyeIcon as Eye,
  EyeSlashIcon as EyeOff,
  SpeedometerIcon as Gauge,
  DotsThreeVerticalIcon as MoreVertical,
  PencilIcon as Pencil,
  PlusIcon as Plus,
  CheckSquareIcon as SquareCheckBig,
  TrashIcon as Trash2,
  TextTIcon as Type,
} from '@phosphor-icons/react';
import { DiceNumericStepper } from '../dice/DiceNumericStepper';
import {
  ARCHIVIO_CELL_MIN_WIDTH,
  ARCHIVIO_DEFAULT_COLUMN_WIDTH,
  archivioCellSortValue,
  archivioToPlainText,
  defaultArchivioCell,
  normalizeArchivioColumns,
  normalizeArchivioRows,
  sortArchivioRows,
  type ArchivioCell,
  type ArchivioCellKind,
  type ArchivioColumn,
  type ArchivioRow,
} from './tiptapArchivio';
import { useAuth } from '../../../auth/AuthContext';
import { useCampaign } from '../../../campaigns/CampaignContext';
import { loadCustomDice } from '../../../../services/supabase/diceCustomDiceService';
import { CustomDieLibraryIcon } from '../dice/CustomDieLibraryIcon';
import { useOptionalDiceSession } from '../dice/DiceSessionContext';
import type { SavedCustomDie } from '../dice/diceTypes';
import { assessModifierFormula, getModifierLookup, MODIFIER_TITLE_FORMAT_DEFAULTS, showInlineBoxTipAbove } from './tiptapInlineModifier';
import { describeFormulaAnomaly, FORMULA_TAG_CLASS, modifierRefTipText, parseModifierValue, splitModifierFormula } from './modifierFormula';
import { DiceEditPanel, ModifierEditPanel } from './NoteModifierMenu';
import { ArchivioCheckboxEditPanel } from './ArchivioCheckboxEditPanel';
import { ArchivioCheckboxSymbolView } from './ArchivioCheckboxSymbol';
import { normalizeArchivioCheckbox, nextArchivioCheckboxState } from './archivioCheckbox';
import type { NoteRect } from './noteFloatingPosition';

type MenuState =
  | { scope: 'block' }
  | { scope: 'column'; col: number }
  | { scope: 'row'; row: number }
  | { scope: 'cell'; row: number; col: number }
  | null;

function createViewId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `archivio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function MenuItem({
  icon: Icon,
  label,
  disabled = false,
  danger = false,
  onSelect,
}: {
  icon: typeof Pencil;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      contentEditable={false}
      disabled={disabled}
      aria-label={label}
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) onSelect();
      }}
      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors duration-[var(--note-ui-duration)] ${
        disabled
          ? 'cursor-not-allowed opacity-40'
          : danger
            ? 'text-[var(--dash-danger-text)] hover:bg-[var(--dash-danger-bg)]'
            : 'text-[var(--dash-text)] hover:bg-[var(--dash-accent)] hover:text-[var(--dash-text-strong)]'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function TriggerButton({
  label,
  onOpen,
  children,
  className = '',
  cell = false,
  padding = 'p-1',
}: {
  label: string;
  onOpen: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
  className?: string;
  /** Trigger di una cella/th Archivio: visibile solo con la cella attiva
   *  (freccia sulla cella o caret dentro), mai per l'hover della nota. */
  cell?: boolean;
  /** Padding del riquadro: la cella Punti lo riduce (p-0.5) per non
   *  consumare larghezza nella colonna già stretta dai due stepper. */
  padding?: string;
}) {
  return (
    <button
      type="button"
      contentEditable={false}
      aria-label={label}
      data-archivio-trigger="true"
      data-menu-dots="true"
      data-menu-dots-cell={cell ? 'true' : undefined}
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(event);
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-md ${padding} text-[var(--dash-muted)] transition-colors duration-[var(--note-ui-duration)] hover:text-[var(--dash-text)] ${className}`}
    >
      {children}
    </button>
  );
}

// Puntini delle celle e delle intestazioni: overlay assoluto che non occupa
// spazio, visibile solo in hover/focus come i menu di Punti e Modificatori.
// Il gruppo ha il nome "cell" perche' il contenitore generico dell'editor e'
// gia' un "group" senza nome: le varianti senza nome risponderebbero a quel
// gruppo e tutti i puntini della nota resterebbero visibili con il focus.
const HOVER_DOTS =
  'absolute right-0 top-1/2 -translate-y-1/2 z-[2] opacity-0 transition-opacity duration-[var(--note-ui-duration)] pointer-events-none group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 focus-visible:opacity-100';

// Nella cella Dado i puntini stanno in alto a destra, INSET dal bordo del
// pulsante di tiro (right-1/top-1: a filo di bordo coprivano la cornice
// arrotondata della cella) e z-[2] gli da' la precedenza di selezione sulle
// pill "Nome" della formula (z-[1]) che arrivano al bordo - la pill ha un'ampia
// zona cliccabile, i puntini no, quindi quando si sovrappongono devono vincere
// loro. I trigger ⋮ non hanno sfondo in hover (regola del sito): un bg
// qui coprirebbe il bordo della pill.
const HOVER_DOTS_TOP =
  'absolute right-1 top-1 z-[2] opacity-0 transition-opacity duration-[var(--note-ui-duration)] pointer-events-none group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 focus-visible:opacity-100';

// Puntini in flusso (non assoluti) per la cella Punti: stanno DENTRO la
// cella, dopo il gruppo massimo, fuori dalle caselle di testo, e occupano
// spazio reale per non finire sopra la cella adiacente. Con table-layout:fixed
// la cella ha larghezza fissa, quindi il contenuto deve stringere (min-w-0).
const HOVER_DOTS_INLINE =
  'shrink-0 z-[2] opacity-0 transition-opacity duration-[var(--note-ui-duration)] pointer-events-none group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 focus-visible:opacity-100';

// Dentro la tabella i menu sarebbero ritagliati dallo scroll orizzontale.
// Il portal tematizzato mantiene disponibili le variabili --dash-*.
function MenuPortal({ anchor, children }: { anchor: { x: number; y: number } | null; children: ReactNode }) {
  const portalContainer = usePortalContainer();
  const menuRef = useRef<HTMLDivElement | null>(null);
  // Prima del misuraggio il menù resta sotto l'ancora: useLayoutEffect lo
  // riposiziona prima del paint, quindi non si vede alcuno scatto.
  const initial = anchor ? { top: anchor.y, left: anchor.x } : null;
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!anchor || !el) return;
    const place = () => {
      const placed = placeFloatingNoteUI(
        { left: anchor.x, right: anchor.x + 2, top: anchor.y, bottom: anchor.y },
        el.offsetWidth,
        el.offsetHeight,
        6,
      );
      el.style.top = `${placed.top}px`;
      el.style.left = `${placed.left}px`;
    };
    place();
    // Le voci (per esempio i dadi custom caricati in async) possono cambiare
    // l'altezza: finché il contenuto si ridimensiona si rimisura.
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [anchor, children]);
  if (!anchor || !initial || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={menuRef}
      data-note-contextual-ui="true"
      data-archivio-menu="true"
      contentEditable={false}
      style={{
        position: 'fixed',
        top: initial.top,
        left: initial.left,
        zIndex: 9997,
        background: 'var(--dash-panel)',
        backgroundColor: 'var(--dash-panel)',
      }}
      className="max-h-[min(60vh,380px)] w-56 overflow-y-auto rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-1 shadow-lg"
    >
      {children}
    </div>,
    portalContainer ?? document.body,
  );
}

function DiceFormulaText({ formula, view, className }: { formula: string; view: EditorView; className?: string }) {
  const tipRef = useRef<(() => void) | null>(null);
  const titleRef = useRef<{ host: HTMLElement; value: string } | null>(null);
  const restoreTitle = () => {
    if (titleRef.current) {
      titleRef.current.host.setAttribute('title', titleRef.current.value);
      titleRef.current = null;
    }
  };
  useEffect(() => () => {
    tipRef.current?.();
    tipRef.current = null;
    restoreTitle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const segments = splitModifierFormula(formula);
  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.kind === 'text' ? (
          <Fragment key={index}>{segment.text}</Fragment>
        ) : (
          <span
            key={index}
            data-modifier-tag={segment.name}
            className={FORMULA_TAG_CLASS}
            onMouseEnter={(event) => {
              if (tipRef.current) return;
              const host = event.currentTarget.closest('[title]') as HTMLElement | null;
              if (host) {
                titleRef.current = { host, value: host.getAttribute('title') ?? host.getAttribute('aria-label') ?? '' };
                host.removeAttribute('title');
              }
              tipRef.current = showInlineBoxTipAbove(
                event.currentTarget,
                modifierRefTipText(segment.name, getModifierLookup(view).get(segment.name)),
              );
            }}
            onMouseLeave={() => {
              tipRef.current?.();
              tipRef.current = null;
              restoreTitle();
            }}
          >
            {segment.name}
          </span>
        ),
      )}
    </span>
  );
}

export function ArchivioView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const columns = normalizeArchivioColumns(node.attrs.columns as unknown);
  const rows = normalizeArchivioRows(node.attrs.rows as unknown, columns);
  const title = typeof node.attrs.title === 'string' ? (node.attrs.title as string) : 'Archivio';
  const titleVisible = (node.attrs.titleVisible as boolean) !== false;

  const [menu, setMenu] = useState<MenuState>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [renamingColumn, setRenamingColumn] = useState<string | null>(null);
  // Le celle Dado mostrano il pulsante di tiro; "Modifica" apre la stessa
  // finestra di modifica dell'elemento Dado (DiceEditPanel, senza il campo
  // Nome: il nome del tiro lo danno riga e colonna).
  const [diceEdit, setDiceEdit] = useState<{ row: number; col: number; y: number } | null>(null);
  const [checkboxEdit, setCheckboxEdit] = useState<{ row: number; col: number; id: string; anchor: NoteRect } | null>(null);
  const [modifierEdit, setModifierEdit] = useState<{ id: string; y: number } | null>(null);
  const [, refreshModifiers] = useState(0);
  const [customDice, setCustomDice] = useState<SavedCustomDie[]>([]);
  const [customDiceLoading, setCustomDiceLoading] = useState(false);
  const customDiceLoadSequenceRef = useRef(0);
  const { user } = useAuth();
  const { activeCampaign } = useCampaign();
  const diceSession = useOptionalDiceSession();
  const portalContainer = usePortalContainer();
  const resizeRef = useRef<{ col: number; startX: number; startWidth: number } | null>(null);
  const hasModifiers = rows.some(row => row.cells.some(cell => cell.kind === 'modifier'));
  useEffect(() => {
    if (!hasModifiers) return;
    const refresh = () => refreshModifiers(revision => revision + 1);
    editor.on('transaction', refresh);
    return () => { editor.off('transaction', refresh); };
  }, [editor, hasModifiers]);
  const modifierLookup = getModifierLookup(editor.view);
  const modifierEditRow = modifierEdit ? rows.findIndex(row => row.cells.some(cell => cell.id === modifierEdit.id && cell.kind === 'modifier')) : -1;
  const modifierEditCol = modifierEditRow >= 0 ? rows[modifierEditRow].cells.findIndex(cell => cell.id === modifierEdit?.id) : -1;
  const editingModifier = modifierEditRow >= 0 ? rows[modifierEditRow].cells[modifierEditCol] : null;

  useEffect(() => {
    if (!modifierEdit) return;
    if (!editingModifier) { setModifierEdit(null); return; }
    const outside = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest('[data-note-modifier-menu="true"], [role="tooltip"]')) return;
      setModifierEdit(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setModifierEdit(null); };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape);
    };
  }, [modifierEdit, editingModifier?.id]);

  const openMenu = (next: MenuState, event: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setAnchor({ x: rect.left, y: rect.bottom });
    setMenu(next);
  };

  const closeMenu = () => {
    setMenu(null);
    setAnchor(null);
  };

  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('[data-archivio-menu="true"]') || target?.closest('[data-archivio-trigger="true"]')) return;
      closeMenu();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape);
    };
  }, [menu]);

  // Finestra di modifica Dado: chiude con Escape o con un click fuori
  // (stesse regole del menu Dado tradizionale; il pannello stesso porta
  // data-note-dice-menu e i click al suo interno restano in).
  useEffect(() => {
    if (!diceEdit) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('[data-note-dice-menu="true"]')) return;
      setDiceEdit(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDiceEdit(null);
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape);
    };
  }, [diceEdit]);

  // Lookup dei Modificatori della nota: la finestra di modifica Dado
  // dell'Archivio propone gli stessi [Modificatori] dell'elemento Dado.
  const diceModifierLookup = diceEdit ? getModifierLookup(editor.view) : null;

  const set = (patch: { title?: string; titleVisible?: boolean; columns?: ArchivioColumn[]; rows?: ArchivioRow[] }) => {
    updateAttributes(patch);
    closeMenu();
  };

  const stopKeys = (event: ReactKeyboardEvent) => {
    event.stopPropagation();
  };

  // Nuova riga che copia gli elementi (kinds) della riga di riferimento, ma non il valore.
  const addRow = (referenceIndex: number | null, insertAt: number) => {
    const reference = referenceIndex !== null ? rows[referenceIndex] : rows[rows.length - 1];
    const cells = columns.map((_, index) => {
      if (index === 0) return defaultArchivioCell('text');
      const source = reference?.cells[index];
      const cell = defaultArchivioCell(source?.kind ?? 'text');
      if (source?.kind === 'checkbox') {
        const config = normalizeArchivioCheckbox(source);
        return { ...cell, ...config, checkboxStates: config.checkboxStates.map(() => 0 as const), checked: false };
      }
      return cell;
    });
    const next = [...rows];
    next.splice(Math.max(0, Math.min(insertAt, next.length)), 0, { id: createViewId(), cells });
    set({ rows: next });
  };

  const addColumnAt = (index: number) => {
    const clamped = Math.max(1, Math.min(index, columns.length));
    const column: ArchivioColumn = { id: createViewId(), label: 'Nuova colonna', width: ARCHIVIO_DEFAULT_COLUMN_WIDTH };
    const nextColumns = [...columns];
    nextColumns.splice(clamped, 0, column);
    const nextRows = rows.map((row) => {
      const cells = [...row.cells];
      cells.splice(clamped, 0, defaultArchivioCell('text'));
      return { ...row, cells };
    });
    set({ columns: nextColumns, rows: nextRows });
  };

  const deleteColumnAt = (index: number) => {
    if (index <= 0 || columns.length <= 2) return;
    set({
      columns: columns.filter((_, i) => i !== index),
      rows: rows.map((row) => ({ ...row, cells: row.cells.filter((_, i) => i !== index) })),
    });
  };

  const moveColumn = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (index <= 0 || target <= 0 || target >= columns.length) return;
    const nextColumns = [...columns];
    const [moved] = nextColumns.splice(index, 1);
    nextColumns.splice(target, 0, moved);
    const nextRows = rows.map((row) => {
      const cells = [...row.cells];
      const [movedCell] = cells.splice(index, 1);
      cells.splice(target, 0, movedCell);
      return { ...row, cells };
    });
    set({ columns: nextColumns, rows: nextRows });
  };

  const convertColumn = (index: number, kind: ArchivioCellKind) => {
    if (index <= 0) return;
    set({
      rows: rows.map((row) => ({
        ...row,
        cells: row.cells.map((cell, i) => (i === index ? defaultArchivioCell(kind) : cell)),
      })),
    });
  };

  const sortByColumn = (index: number, direction: 'asc' | 'desc') => {
    set({ rows: sortArchivioRows(rows, index, direction) });
  };

  const deleteRowAt = (index: number) => {
    set({ rows: rows.filter((_, i) => i !== index) });
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    set({ rows: next });
  };

  const transformCell = (rowIndex: number, colIndex: number, kind: ArchivioCellKind) => {
    set({
      rows: rows.map((row, r) =>
        r !== rowIndex
          ? row
          : { ...row, cells: row.cells.map((cell, c) => (c === colIndex ? defaultArchivioCell(kind) : cell)) },
      ),
    });
  };

  const updateCell = (rowIndex: number, colIndex: number, patch: Partial<ArchivioCell>) => {
    const next = rows.map((row, r) =>
      r !== rowIndex
        ? row
        : {
            ...row,
            cells: row.cells.map((cell, c) => {
              if (c !== colIndex) return cell;
              const merged = { ...cell, ...patch };
              if (merged.kind === 'points' && merged.maxEnabled !== false && merged.value > merged.max) merged.value = merged.max;
              return merged;
            }),
          },
    );
    updateAttributes({ rows: next });
  };

  // Libreria dadi Custom della campagna, caricata all'apertura del selettore.
  const loadDiceLibrary = async () => {
    const sequence = ++customDiceLoadSequenceRef.current;
    if (!user?.id || !activeCampaign?.id) {
      setCustomDice([]);
      setCustomDiceLoading(false);
      return;
    }
    setCustomDiceLoading(true);
    try {
      const loaded = await loadCustomDice(activeCampaign.id, user.id);
      if (sequence !== customDiceLoadSequenceRef.current) return;
      setCustomDice(loaded);
    } catch (error) {
      console.error("Errore caricamento dadi Custom per l'Archivio:", error);
      if (sequence === customDiceLoadSequenceRef.current) setCustomDice([]);
    } finally {
      if (sequence === customDiceLoadSequenceRef.current) setCustomDiceLoading(false);
    }
  };

  // "Modifica" sulle celle Dado: apre la finestra condivisa con l'elemento
  // Dado (Tipo Standard/Custom, Valore, Modificatori) caricando la libreria
  // dei dadi Custom della campagna per il selettore.
  const openDiceEditor = (rowIndex: number, colIndex: number) => {
    const openY = anchor?.y ?? window.innerHeight / 2;
    closeMenu();
    setModifierEdit(null);
    setCheckboxEdit(null);
    setDiceEdit({ row: rowIndex, col: colIndex, y: openY });
    void loadDiceLibrary();
  };

  const openCheckboxEditor = (rowIndex: number, colIndex: number) => {
    const cell = rows[rowIndex]?.cells[colIndex];
    if (!cell) return;
    const point = anchor ?? { x: editor.view.dom.getBoundingClientRect().left, y: window.innerHeight / 2 };
    closeMenu();
    setDiceEdit(null);
    setModifierEdit(null);
    setCheckboxEdit({ row: rowIndex, col: colIndex, id: cell.id,
      anchor: { left: point.x, right: point.x + 2, top: point.y, bottom: point.y } });
  };

  const openModifierEditor = (rowIndex: number, colIndex: number) => {
    const cell = rows[rowIndex]?.cells[colIndex];
    if (!cell || cell.kind !== 'modifier') return;
    const y = anchor?.y ?? window.innerHeight / 2;
    closeMenu();
    setDiceEdit(null);
    setCheckboxEdit(null);
    setModifierEdit({ id: cell.id, y });
  };

  // Nome del tiro in chat: "<Nome riga> - <colonna>" (es. "Arco Lungo — Danno").
  const diceRollName = (rowIndex: number, colIndex: number) => {
    const rowName = (rows[rowIndex]?.cells[0]?.text ?? '').trim();
    const label = columnLabel(columns[colIndex]);
    return rowName ? `${rowName} — ${label}` : label;
  };

  const rollCellDice = (rowIndex: number, colIndex: number) => {
    const cell = rows[rowIndex]?.cells[colIndex];
    if (!cell || cell.kind !== 'dice' || !diceSession) return;
    const name = diceRollName(rowIndex, colIndex);
    try {
      if (cell.mode === 'custom') {
        if (!cell.customDie) return;
        diceSession.submitInlineCustomDieRoll({ name, quantity: cell.quantity, customDie: cell.customDie });
        return;
      }
      const formula = cell.text.trim();
      if (!formula) return;
      // I tag "[Nome]" si risolvono sui valori correnti della nota, come
      // nell'elemento Dado standard (stesso lookup, stesso evento di tiro).
      const lookup = getModifierLookup(editor.view);
      const resolveName = (refName: string) => {
        const entry = lookup.get(refName);
        return entry ? { value: entry.value, formula: entry.formula } : null;
      };
      diceSession.submitModifierRoll({ name, expression: formula, formula, resolveName });
    } catch (error) {
      console.error('Errore tiro Dado Archivio:', error);
    }
  };

  const focusCellEditor = (cellId: string) => {
    closeMenu();
    // L'input della cella e' gia' montato: il rAF lo mette a fuoco.
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-archivio-cell-input="${cellId}"]`)?.focus();
    });
  };

  const duplicateArchive = () => {
    closeMenu();
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const freshColumns = columns.map((column) => ({ ...column, id: createViewId() }));
    const freshRows = rows.map((row) => ({
      id: createViewId(),
      cells: row.cells.map((cell) => ({ ...cell, id: createViewId() })),
    }));
    const type = editor.view.state.schema.nodes.archivio;
    if (!type) return;
    const created = type.create({
      archiveId: createViewId(),
      title,
      titleVisible,
      columns: freshColumns,
      rows: freshRows,
    });
    editor.view.dispatch(editor.view.state.tr.insert(pos + node.nodeSize, created));
  };

  const copyArchive = async () => {
    const text = archivioToPlainText(title, titleVisible, columns, rows);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    closeMenu();
  };

  const deleteArchive = () => {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    editor.view.dispatch(editor.view.state.tr.delete(pos, pos + node.nodeSize));
  };

  const startResize = (event: ReactMouseEvent, colIndex: number) => {
    event.preventDefault();
    event.stopPropagation();
    const startWidth = columns[colIndex]?.width ?? ARCHIVIO_DEFAULT_COLUMN_WIDTH;
    resizeRef.current = { col: colIndex, startX: event.clientX, startWidth };
    const base = columns.map((column) => ({ ...column }));
    const onMove = (ev: MouseEvent) => {
      const current = resizeRef.current;
      if (!current) return;
      const next = Math.max(ARCHIVIO_CELL_MIN_WIDTH, Math.round(current.startWidth + (ev.clientX - current.startX)));
      updateAttributes({ columns: base.map((column, i) => (i === current.col ? { ...column, width: next } : column)) });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderCellEditor = (cell: ArchivioCell, rowIndex: number, colIndex: number) => {
    if (cell.kind === 'checkbox') {
      const config = normalizeArchivioCheckbox(cell);
      return (
        <span role="group" aria-label="Checkbox della cella" className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-1">
          {config.checkboxStates.map((state, index) => (
            <button key={index} type="button" role="checkbox" contentEditable={false}
              data-archivio-checkbox="true" data-checkbox-index={index} data-checkbox-state={state}
              data-archivio-cell-input={index === 0 ? cell.id : undefined}
              aria-checked={state === 1 ? 'mixed' : state === 2}
              aria-label={`Checkbox ${index + 1} di ${config.checkboxCount}: ${state === 0 ? 'vuota' : state === 1 ? 'mezzo valore' : 'piena'}`}
              onMouseDown={event => event.stopPropagation()} onKeyDown={stopKeys}
              onClick={event => {
                event.stopPropagation();
                const checkboxStates = config.checkboxStates.map((value, i) => i === index ? nextArchivioCheckboxState(value, config.checkboxHalf) : value);
                updateCell(rowIndex, colIndex, { ...config, checkboxStates, checked: checkboxStates[0] === 2 });
              }}
              className="tiptap-archivio-checkbox h-4 w-4 shrink-0 cursor-pointer p-0 text-[var(--dash-text)]">
              <ArchivioCheckboxSymbolView symbol={config.checkboxSymbol} state={state} className="h-full w-full" />
            </button>
          ))}
        </span>
      );
    }
if (cell.kind === 'points') {
      const maxEnabled = cell.maxEnabled !== false;
      // Stepper condiviso del sito (DiceNumericStepper): il + e il - stanno
      // DENTRO la casella, ai lati del numero, stesso stile usato ovunque
      // (menu checkbox, quantita', pannelli dadi). Con massimo il gruppo si
      // ripete con lo slash: [valore] / [massimo], poi i puntini in flusso.
      return (
        <span
          className="relative flex min-w-0 items-center justify-start gap-0.5 group/points flex-1 [&>div]:h-7 [&_button]:w-5 [&_button_svg]:h-3 [&_button_svg]:w-3 [&_input]:text-xs [&_input]:px-0.5"
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={stopKeys}
        >
          <DiceNumericStepper
            value={cell.value}
            onChange={(value) => updateCell(rowIndex, colIndex, { value })}
            min={0}
            integer
            fullWidth
            ariaLabel="Valore punti"
          />
          {maxEnabled && (
            <React.Fragment>
              <span className="flex-shrink-0 text-xs text-[var(--dash-muted)]">/</span>
              <DiceNumericStepper
                value={cell.max}
                onChange={(value) => updateCell(rowIndex, colIndex, { max: value })}
                min={0}
                integer
                fullWidth
                ariaLabel="Massimo punti"
              />
            </React.Fragment>
          )}
        </span>
      );
    }
    if (cell.kind === 'dice') {
      // La cella e' sempre un pulsante di tiro a tutta larghezza, senza
      // titolo: solo il valore (o la faccia del dado Custom con la
      // quantita'). Il tasto Modifica del menu apre la finestra condivisa
      // di modifica Dado (DiceEditPanel), qui senza il campo Nome.
      const rollLabel = `Tira ${diceRollName(rowIndex, colIndex)}`;
      return (
        <button
          type="button"
          contentEditable={false}
          data-archivio-dice="true"
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            rollCellDice(rowIndex, colIndex);
          }}
          aria-label={rollLabel}
          title={rollLabel}
              className="relative flex min-h-7 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-surface-2)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--dash-text)] transition-colors duration-[var(--note-ui-duration)] hover:border-[var(--dash-accent)] hover:bg-[var(--dash-surface)] hover:text-[var(--dash-text-strong)] overflow-hidden"
        >
          <Dices
            aria-hidden="true"
            className="pointer-events-none absolute -left-[0.22em] -bottom-[0.3em] h-[1.7em] w-[1.7em] text-[var(--dash-accent-2)] opacity-50"
          />
          {cell.mode === 'custom' && cell.customDie ? (
            <span className="relative z-[1] flex items-center justify-center gap-1.5">
              {/* Quantita' grande quanto il dado custom (shell mini h-6 =
                  24px): faceOffsetY nullo per tenere la faccia al centro. */}
              <span className="text-2xl font-bold leading-none">{cell.quantity}</span>
              <CustomDieLibraryIcon die={cell.customDie} size="mini" />
            </span>
          ) : (
            <DiceFormulaText
              formula={cell.text || '1d6'}
              view={editor.view}
              className="relative z-[1] min-w-0 break-words text-center"
            />
          )}
        </button>
      );
    }
    if (cell.kind === 'modifier') {
      // Nessun nome proprio: le formule fanno riferimento ai modificatori
      // della nota, senza registrare la cella come modificatore nominato.
      const assessment = assessModifierFormula('', cell.formula, modifierLookup);
      const rollable = !assessment.anomalous && (cell.formula.trim() ? assessment.hasDice : parseModifierValue(cell.text)?.kind === 'dice');
      const tip = assessment.anomalous ? describeFormulaAnomaly(cell.formula, modifierLookup, '') : cell.formula.trim();
      return (
        <button
          type="button"
          contentEditable={false}
          data-archivio-modifier="true"
          data-modifier-anomalous={assessment.anomalous ? 'true' : 'false'}
          title={tip || undefined}
          onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); }}
          onClick={(event) => {
            event.stopPropagation();
            if (!rollable || !diceSession) return;
            diceSession.submitModifierRoll({
              name: diceRollName(rowIndex, colIndex), expression: cell.text, formula: cell.formula,
              resolveName: name => { const entry = modifierLookup.get(name); return entry ? { value: entry.value, formula: entry.formula } : null; },
            });
          }}
          onKeyDown={stopKeys}
          aria-label="Modificatore"
          className={`relative flex min-h-7 w-full min-w-0 items-center justify-center rounded-md border px-2 py-0.5 text-center text-xs font-semibold whitespace-pre-wrap break-words overflow-hidden ${assessment.anomalous
            ? 'border-[var(--dash-danger-border)] bg-[var(--dash-danger-bg)] text-[var(--dash-danger-text)]'
            : rollable ? 'cursor-pointer border-[var(--dash-accent-2)] bg-[var(--dash-surface-2)] text-[var(--dash-text)]'
              : 'cursor-default border-[var(--dash-border-soft)] bg-[var(--dash-surface-2)] text-[var(--dash-text)]'}`}
        >
          <Cog aria-hidden="true" data-note-element-category-icon="Cog" className="pointer-events-none absolute -left-[0.4em] -bottom-[0.3em] h-[1.7em] w-[1.7em] text-[var(--dash-accent-2)] opacity-50" />
          <span className="relative z-[1]">{cell.text || '0'}</span>
        </button>
      );
    }
    return (
      <input
        data-archivio-cell-input={cell.id}
        value={cell.text}
        onChange={(event) => updateCell(rowIndex, colIndex, { text: event.target.value })}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={stopKeys}
        aria-label={colIndex === 0 ? 'Nome' : 'Testo'}
        placeholder={colIndex === 0 ? 'Nome' : ''}
        className="min-w-0 flex-1 bg-transparent px-0.5 py-1 text-xs text-[var(--dash-text)] outline-none placeholder:text-[var(--dash-muted)]"
      />
    );
  };

  const transformItems = (cell: ArchivioCell, rowIndex: number, colIndex: number) => {
    const options: Array<{ kind: ArchivioCellKind; label: string; icon: typeof Type }> = [
      { kind: 'text', label: 'Trasforma in Testo', icon: Type },
      { kind: 'dice', label: 'Trasforma in Dado', icon: Dices },
      { kind: 'checkbox', label: 'Trasforma in Checkbox', icon: SquareCheckBig },
      { kind: 'points', label: 'Trasforma in Punti', icon: Gauge },
      { kind: 'modifier', label: 'Trasforma in Modificatore', icon: Cog },
    ];
    return (
      <>
        {cell.kind === 'checkbox' && (
          <label className="block px-2.5 py-1 space-y-1 text-xs text-[var(--dash-text)]">
            <span>Numero di checkbox</span>
            <DiceNumericStepper
              value={cell.checkboxCount ?? 1}
              onChange={(value) => updateCell(rowIndex, colIndex, { checkboxCount: value })}
              min={1}
              max={50}
              integer
              fullWidth
              ariaLabel="Numero di checkbox"
            />
          </label>
        )}
        {cell.kind === 'points' && (
          <MenuItem
            icon={cell.maxEnabled !== false ? Gauge : Gauge}
            label={cell.maxEnabled !== false ? 'Disabilita Massimo' : 'Abilita Massimo'}
            onSelect={() => { updateCell(rowIndex, colIndex, { maxEnabled: !cell.maxEnabled }); closeMenu(); }}
          />
        )}
        {cell.kind !== 'text' && cell.kind !== 'points' && (
          <MenuItem
            icon={Pencil}
            label="Modifica"
            onSelect={() => {
              if (cell.kind === 'dice') openDiceEditor(rowIndex, colIndex);
              else if (cell.kind === 'checkbox') openCheckboxEditor(rowIndex, colIndex);
              else if (cell.kind === 'modifier') openModifierEditor(rowIndex, colIndex);
              else focusCellEditor(cell.id);
            }}
          />
        )}
        {options
          .filter((option) => option.kind !== cell.kind)
          .map((option) => (
            <MenuItem
              key={option.kind}
              icon={option.icon}
              label={option.label}
              onSelect={() => transformCell(rowIndex, colIndex, option.kind)}
            />
          ))}
      </>
    );
  };

  const columnMenu = (colIndex: number) => {
    const isFirst = colIndex === 0;
    const isSecond = colIndex === 1;
    return (
      <>
        <MenuItem
          icon={Pencil}
          label="Rinomina"
          onSelect={() => {
            setRenamingColumn(columns[colIndex]?.id ?? null);
            closeMenu();
          }}
        />
        <MenuItem icon={ArrowUp} label="Ordinamento crescente" onSelect={() => sortByColumn(colIndex, 'asc')} />
        <MenuItem icon={ArrowDown} label="Ordinamento decrescente" onSelect={() => sortByColumn(colIndex, 'desc')} />
        {isFirst ? (
          <MenuItem icon={Plus} label="Aggiungi una colonna dopo" onSelect={() => addColumnAt(colIndex + 1)} />
        ) : (
          <>
            <MenuItem icon={Plus} label="Aggiungi una colonna prima" onSelect={() => addColumnAt(colIndex)} />
            <MenuItem icon={Plus} label="Aggiungi una colonna dopo" onSelect={() => addColumnAt(colIndex + 1)} />
            <MenuItem
              icon={ArrowLeft}
              label="Muovi a sinistra"
              disabled={isSecond}
              onSelect={() => moveColumn(colIndex, -1)}
            />
            <MenuItem
              icon={ArrowRight}
              label="Muovi a destra"
              disabled={colIndex >= columns.length - 1}
              onSelect={() => moveColumn(colIndex, 1)}
            />
            <MenuItem icon={Type} label="Converti tutto in testo" onSelect={() => convertColumn(colIndex, 'text')} />
            <MenuItem icon={Dices} label="Converti tutto in dadi" onSelect={() => convertColumn(colIndex, 'dice')} />
            <MenuItem icon={Cog} label="Converti tutto in Modificatori" onSelect={() => convertColumn(colIndex, 'modifier')} />
            <MenuItem
              icon={SquareCheckBig}
              label="Converti tutto in Checkbox"
              onSelect={() => convertColumn(colIndex, 'checkbox')}
            />
            <MenuItem icon={Gauge} label="Converti tutto in punti" onSelect={() => convertColumn(colIndex, 'points')} />
            <MenuItem
              icon={Trash2}
              label="Cancella colonna"
              danger
              disabled={columns.length <= 2}
              onSelect={() => deleteColumnAt(colIndex)}
            />
          </>
        )}
      </>
    );
  };

  return (
    <NodeViewWrapper className="tiptap-archivio" data-archivio-root="true">
      <div
        contentEditable={false}
        className="overflow-hidden rounded-[var(--note-block-radius)] border border-[var(--dash-border-soft)] bg-[var(--dash-panel)]"
      >
        <div className="flex items-center justify-between gap-2 px-[var(--note-block-padding-x)] py-1">
          <div className="min-w-0 flex-1">
            {titleVisible ? (
              <input
                value={title}
                onChange={(event) => updateAttributes({ title: event.target.value })}
                onMouseDown={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
                }}
                aria-label="Titolo archivio"
                placeholder="Archivio"
                className="w-full min-w-0 bg-transparent text-sm font-bold text-[var(--dash-text-strong)] outline-none placeholder:text-[var(--dash-muted)]"
              />
            ) : null}
          </div>
          <div className="group flex shrink-0 items-center gap-1">
            <TriggerButton label="Aggiungi riga" onOpen={() => addRow(null, rows.length)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </TriggerButton>
            <TriggerButton
              label="Menu archivio"
              onOpen={(event) => {
                if (menu?.scope === 'block') closeMenu();
                else openMenu({ scope: 'block' }, event);
              }}
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </TriggerButton>
          </div>
          {menu?.scope === 'block' && (
            <MenuPortal anchor={anchor}>
              <MenuItem icon={Plus} label="Aggiungi riga" onSelect={() => addRow(null, rows.length)} />
              <MenuItem icon={Plus} label="Aggiungi colonna" onSelect={() => addColumnAt(columns.length)} />
              <MenuItem
                icon={titleVisible ? EyeOff : Eye}
                label={titleVisible ? 'Nascondi il Titolo' : 'Mostra il Titolo'}
                onSelect={() => set({ titleVisible: !titleVisible })}
              />
              <MenuItem icon={Copy} label="Duplica" onSelect={duplicateArchive} />
              <MenuItem icon={Clipboard} label="Copia" onSelect={copyArchive} />
              <MenuItem icon={Trash2} label="Elimina" danger onSelect={deleteArchive} />
            </MenuPortal>
          )}
        </div>

        <div className="tiptap-archivio-scroll overflow-x-auto px-2 pb-1">
          <table className="w-full border-collapse" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              {columns.map((column) => (
                <col key={column.id} style={{ width: column.width }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {columns.map((column, colIndex) => (
                  <th
                    key={column.id}
                    className="group/cell relative border-b border-[var(--dash-border-soft)] px-[var(--note-cell-padding-x)] py-1 text-left align-middle"
                  >
                    <span className="relative flex min-w-0 items-center gap-1">
                      {renamingColumn === column.id ? (
                        <input
                          autoFocus
                          value={column.label}
                          onChange={(event) =>
                            updateAttributes({
                              columns: columns.map((item) =>
                                item.id === column.id ? { ...item, label: event.target.value } : item,
                              ),
                            })
                          }
                          onBlur={() => setRenamingColumn(null)}
                          onMouseDown={(event) => event.stopPropagation()}
                          onKeyDown={(event) => {
                            event.stopPropagation();
                            if (event.key === 'Enter') setRenamingColumn(null);
                            if (event.key === 'Escape') setRenamingColumn(null);
                          }}
                          aria-label="Rinomina colonna"
                          className="min-w-0 flex-1 rounded border border-[var(--dash-accent)] bg-[var(--dash-surface)] px-1 py-0.5 text-xs text-[var(--dash-text)] outline-none"
                        />
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--dash-muted)]">
                          {column.label}
                        </span>
                      )}
                      <TriggerButton
                        label={`Menu colonna ${column.label}`}
                        cell={true}
                        className={HOVER_DOTS}
                        onOpen={(event) => {
                          if (menu?.scope === 'column' && menu.col === colIndex) closeMenu();
                          else openMenu({ scope: 'column', col: colIndex }, event);
                        }}
                      >
                        <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      </TriggerButton>
                    </span>
                    {menu?.scope === 'column' && menu.col === colIndex && (
                      <MenuPortal anchor={anchor}>{columnMenu(colIndex)}</MenuPortal>
                    )}
                    {colIndex < columns.length - 1 && (
                      <span
                        role="separator"
                        aria-label="Ridimensiona colonna"
                        contentEditable={false}
                        onMouseDown={(event) => startResize(event, colIndex)}
                        className="tiptap-archivio-resize-handle"
                      />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={row.id} className="border-b border-[var(--dash-border-soft)] last:border-b-0">
                  {row.cells.map((cell, colIndex) => (
                    <td key={cell.id} className="group/cell relative px-[var(--note-cell-padding-x)] py-1 align-middle">
                      {colIndex === 0 ? (
                        <span className="relative flex min-w-0 items-center gap-1">
                          <span className="flex min-w-0 flex-1 items-center">
                            {renderCellEditor(cell, rowIndex, colIndex)}
                          </span>
                          <TriggerButton
                            label={`Menu riga ${rowIndex + 1}`}
                            cell={true}
                            className={HOVER_DOTS}
                            onOpen={(event) => {
                              if (menu?.scope === 'row' && menu.row === rowIndex) closeMenu();
                              else openMenu({ scope: 'row', row: rowIndex }, event);
                            }}
                          >
                            <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                          </TriggerButton>
                          {menu?.scope === 'row' && menu.row === rowIndex && (
                            <MenuPortal anchor={anchor}>
                              <MenuItem icon={Plus} label="Aggiungi riga prima" onSelect={() => addRow(rowIndex, rowIndex)} />
                              <MenuItem
                                icon={Plus}
                                label="Aggiungi riga dopo"
                                onSelect={() => addRow(rowIndex, rowIndex + 1)}
                              />
                              <MenuItem
                                icon={Plus}
                                label="Aggiungi colonna dopo"
                                onSelect={() => addColumnAt(columns.length)}
                              />
                              <MenuItem
                                icon={ArrowUp}
                                label="Muovi riga sopra"
                                disabled={rowIndex <= 0}
                                onSelect={() => moveRow(rowIndex, -1)}
                              />
                              <MenuItem
                                icon={ArrowDown}
                                label="Muovi riga sotto"
                                disabled={rowIndex >= rows.length - 1}
                                onSelect={() => moveRow(rowIndex, 1)}
                              />
                              <MenuItem icon={Trash2} label="Cancella riga" danger onSelect={() => deleteRowAt(rowIndex)} />
                            </MenuPortal>
                          )}
                        </span>
) : (cell.kind === 'points' ? (
                        <span className="relative flex min-w-0 items-center justify-center gap-0.5 group/points">
                          {renderCellEditor(cell, rowIndex, colIndex)}
                          <TriggerButton
                            label={`Menu cella ${columnLabel(columns[colIndex])} riga ${rowIndex + 1}`}
                            cell={true}
                            className={HOVER_DOTS_INLINE}
                            padding="p-0.5"
                            onOpen={(event) => {
                              if (menu?.scope === 'cell' && menu.row === rowIndex && menu.col === colIndex) closeMenu();
                              else openMenu({ scope: 'cell', row: rowIndex, col: colIndex }, event);
                            }}
                          >
                            <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                          </TriggerButton>
                          {menu?.scope === 'cell' && menu.row === rowIndex && menu.col === colIndex && (
                            <MenuPortal anchor={anchor}>{transformItems(cell, rowIndex, colIndex)}</MenuPortal>
                          )}
                        </span>
                      ) : (
                        <span className="relative flex min-w-0 items-center gap-1">
                          <span className={`flex min-w-0 flex-1 items-center ${cell.kind === 'checkbox' ? 'justify-start' : 'justify-center'}`}>
                            {renderCellEditor(cell, rowIndex, colIndex)}
                          </span>
                          <TriggerButton
                            label={`Menu cella ${columnLabel(columns[colIndex])} riga ${rowIndex + 1}`}
                            cell={true}
                            className={cell.kind === 'dice' || cell.kind === 'modifier' ? HOVER_DOTS_TOP : HOVER_DOTS}
                            onOpen={(event) => {
                              if (menu?.scope === 'cell' && menu.row === rowIndex && menu.col === colIndex) closeMenu();
                              else openMenu({ scope: 'cell', row: rowIndex, col: colIndex }, event);
                            }}
                          >
                            <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                          </TriggerButton>
                          {menu?.scope === 'cell' && menu.row === rowIndex && menu.col === colIndex && (
                            <MenuPortal anchor={anchor}>{transformItems(cell, rowIndex, colIndex)}</MenuPortal>
                          )}
                        </span>
                      )) }
                      {colIndex < columns.length - 1 && (
                        <span
                          role="separator"
                          aria-label="Ridimensiona colonna"
                          contentEditable={false}
                          onMouseDown={(event) => startResize(event, colIndex)}
                          className="tiptap-archivio-resize-handle"
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-2 py-3 text-center text-xs text-[var(--dash-muted)]">
                    Nessuna riga: premi + per aggiungere la prima.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {checkboxEdit && rows[checkboxEdit.row]?.cells[checkboxEdit.col]?.id === checkboxEdit.id && rows[checkboxEdit.row].cells[checkboxEdit.col].kind === 'checkbox' && createPortal(
        <ArchivioCheckboxEditPanel key={checkboxEdit.id} anchor={checkboxEdit.anchor}
          initial={normalizeArchivioCheckbox(rows[checkboxEdit.row].cells[checkboxEdit.col])}
          onSave={config => {
            updateCell(checkboxEdit.row, checkboxEdit.col, { ...config, checked: config.checkboxStates[0] === 2 });
            setCheckboxEdit(null);
          }}
          onCancel={() => setCheckboxEdit(null)} />,
        portalContainer ?? document.body,
      )}
      {modifierEdit && editingModifier && createPortal(
        <ModifierEditPanel
          key={editingModifier.id}
          top={Math.max(8, Math.min(modifierEdit.y + 8, window.innerHeight - 320))}
          left={Math.max(8, Math.min(editor.view.dom.getBoundingClientRect().left + editor.view.dom.getBoundingClientRect().width / 2 - 116, window.innerWidth - 240))}
          name={diceRollName(modifierEditRow, modifierEditCol)}
          modifierName=""
          modifiers={[...modifierLookup.values()]}
          lookup={modifierLookup}
          initialValue={editingModifier.text || '0'}
          initialFormula={editingModifier.formula}
          onSave={(value, formula) => {
            updateCell(modifierEditRow, modifierEditCol, { text: value, formula });
            setModifierEdit(null);
          }}
          onCancel={() => setModifierEdit(null)} />,
        portalContainer ?? document.body,
      )}
      {diceEdit && diceModifierLookup && rows[diceEdit.row]?.cells[diceEdit.col] && (
        createPortal(
          <DiceEditPanel
            key={`archivio-dice-${diceEdit.row}-${diceEdit.col}`}
            top={Math.max(8, Math.min(diceEdit.y + 8, window.innerHeight - 320))}
            left={Math.max(
              8,
              Math.min(
                editor.view.dom.getBoundingClientRect().left + editor.view.dom.getBoundingClientRect().width / 2 - 116,
                window.innerWidth - 240,
              ),
            )}
            name={diceRollName(diceEdit.row, diceEdit.col)}
            modifiers={[...diceModifierLookup.values()]}
            lookup={diceModifierLookup}
            customDice={customDice}
            customDiceLoading={customDiceLoading}
            initialName=""
            initialTitle={MODIFIER_TITLE_FORMAT_DEFAULTS}
            initialFormula={rows[diceEdit.row].cells[diceEdit.col].text || '1d6'}
            initialMode={rows[diceEdit.row].cells[diceEdit.col].mode}
            initialQuantity={rows[diceEdit.row].cells[diceEdit.col].quantity}
            initialCustomDie={rows[diceEdit.row].cells[diceEdit.col].customDie}
            dicePos={-1}
            showName={false}
            onSave={(_name, formula, _title, mode, quantity, customDie) => {
              updateCell(diceEdit.row, diceEdit.col, { text: formula || '1d6', mode, quantity, customDie });
              setDiceEdit(null);
            }}
            onCancel={() => setDiceEdit(null)}
          />,
          portalContainer ?? document.body,
        )
      )}
    </NodeViewWrapper>
  );
}

function columnLabel(column: ArchivioColumn | undefined): string {
  return column?.label ?? '';
}

export type ArchivioSortValue = string | number;

export function archivioSortValueForTest(cell: ArchivioCell): ArchivioSortValue {
  return archivioCellSortValue(cell);
}
