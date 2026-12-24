import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DotsThreeIcon as MoreHorizontal, DotsThreeVerticalIcon as MoreVertical } from '@phosphor-icons/react';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip';

export interface EntityKebabMenuItem {
  key: string;
  icon: React.ReactNode;
  label: string;
  labelClassName?: string;
  onClick: () => void;
  danger?: boolean;
  /** Riga non interattiva (stile attenuato, click ignorato) - usata per
   *  predisposizioni non ancora attive (es. "Richiedibile" in
   *  MyCharactersPage.tsx), non per stati di caricamento transitori. */
  disabled?: boolean;
  /** Controllo allineato a destra della label (es. uno Switch) - la riga
   *  resta comunque un singolo <button>, pensato per il caso disabled in
   *  cui il controllo stesso non è cliccabile. */
  trailing?: React.ReactNode;
  /** Stato ON/OFF reso nel portal con i colori letti dal pulsante di apertura. */
  toggleChecked?: boolean;
  /** Tooltip stilizzato (componente condiviso Tooltip/TooltipTrigger/
   *  TooltipContent, palette-aware) - non un title= nativo. */
  tooltip?: string;
  /** Non chiude il menu dopo il click - per voci a comportamento toggle
   *  (es. uno Switch in trailing) dove l'utente si aspetta di vedere il
   *  cambio di stato invece che il menu sparire subito, o di poter
   *  ripetere l'azione senza riaprire il menu. Default false (comportamento
   *  invariato per tutte le altre voci: chiudi dopo il click). */
  keepOpenAfterClick?: boolean;
}

export interface EntityKebabMenuColors {
  panel: string;
  border: string;
  text: string;
  dangerText?: string;
  accent?: string;
}

interface EntityKebabMenuProps {
  items: EntityKebabMenuItem[];
  colors: EntityKebabMenuColors;
  footer?: React.ReactNode;
  onOpen?: () => void;
  disabled?: boolean;
  buttonClassName?: string;
  menuWidthClassName?: string;
  menuWidthPx?: number;
  /** Elemento entro cui il dropdown deve restare (clampato/capovolto se
   *  altrimenti uscirebbe) - assente in tutti i call site tranne
   *  TipTapTableMenu.tsx, che mantengono cosi' l'attuale posizionamento
   *  fixed-to-viewport invariato. Il bottone ⋮ resta posizionato da chi lo
   *  usa (in TipTapTableMenu.tsx, da Floating UI via BubbleMenu) - questa
   *  prop vincola SOLO il dropdown, che e' un portal su document.body
   *  indipendente e altrimenti privo di qualunque collision detection. */
  boundaryElement?: HTMLElement | null;
  /** 'vertical' (default, icona MoreVertical) per tutti i call site
   *  esistenti - 'horizontal' (MoreHorizontal) richiesto solo per
   *  TipTapTableMenu.tsx, dove il menu si affianca al bordo della tabella
   *  invece che a una riga di testo/card, contesto dove l'icona
   *  orizzontale legge meglio. */
  iconOrientation?: 'vertical' | 'horizontal';
}

// Al massimo un EntityKebabMenu aperto alla volta in tutta l'app - variabile
// di modulo (non React state) perche' coordina istanze diverse senza un
// Context/Provider che richiederebbe toccare i punti che gia' usano questo
// componente (MyCharactersPage.tsx, SessionCharactersPanel.tsx,
// NPCsManager.tsx, MonstersManager.tsx). Ogni istanza si registra come
// "attiva" quando si apre e si deregistra quando si chiude/smonta; aprirne
// una nuova chiude prima quella precedente - senza questo, il click sul
// trigger di un menu chiama stopPropagation() e impedisce al listener
// "chiudi al click fuori" di un altro menu gia' aperto di accorgersene,
// lasciandoli aperti entrambi (bug trovato il 2026-07-19).
let activeMenuClose: (() => void) | null = null;

export function EntityKebabMenu({
  items,
  colors,
  footer,
  onOpen,
  disabled = false,
  buttonClassName = 'flex h-8 w-8 items-center justify-center rounded-lg text-[var(--dash-muted)] transition-colors hover:text-[var(--dash-text-strong)]',
  menuWidthClassName = 'w-60',
  menuWidthPx = 240,
  boundaryElement = null,
  iconOrientation = 'vertical',
}: EntityKebabMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [popupColors, setPopupColors] = useState<EntityKebabMenuColors | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);

  // Vincola il dropdown (portal indipendente su document.body, vedi sotto -
  // nessuna collision detection propria) dentro boundaryElement, se fornito.
  // Gira DOPO che il dropdown e' gia' renderizzato con la posizione iniziale
  // (rect.bottom+4/rect.right-menuWidthPx sotto), perche' l'altezza reale
  // dipende dal numero di voci e non e' nota prima - useLayoutEffect invece
  // di useEffect per applicare la correzione prima del paint, senza flash
  // visibile nella posizione sbagliata.
  useLayoutEffect(() => {
    if (!open || !position || !boundaryElement || !dropdownRef.current || !buttonRef.current) return;

    const boundary = boundaryElement.getBoundingClientRect();
    const menu = dropdownRef.current.getBoundingClientRect();
    const buttonRect = buttonRef.current.getBoundingClientRect();
    // 0, non un valore arbitrario positivo: stessa correzione applicata al
    // boundary di flip/shift in TipTapTableMenu.tsx (bug segnalato
    // 2026-07-29) - un padding qui avrebbe fatto scattare il clamp
    // orizzontale anche nel caso comune (dropdown allineato a destra
    // dell'icona, gia' vicina al bordo destro del boundary per costruzione
    // quando la tabella riempie la larghezza disponibile), non solo nei
    // casi limite dove serve davvero.
    const padding = 0;

    let { top, left } = position;

    // Verticale: se il dropdown sfora il bordo inferiore del boundary,
    // prova ad aprirlo verso l'alto invece che verso il basso (stesso
    // principio del flip di Floating UI gia' usato per l'icona in
    // TipTapTableMenu.tsx) - se non c'e' spazio nemmeno sopra, clampa al
    // bordo inferiore: imprecisione minore accettata negli stessi termini
    // gia' documentati altrove nel progetto per casi limite analoghi.
    if (top + menu.height > boundary.bottom - padding) {
      const openUpward = buttonRect.top - menu.height - 4;
      top = openUpward >= boundary.top + padding ? openUpward : boundary.bottom - padding - menu.height;
    }

    left = Math.min(Math.max(left, boundary.left + padding), boundary.right - padding - menu.width);

    if (top !== position.top || left !== position.left) {
      setPosition({ top, left });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, position, boundaryElement]);

  // Chiude il menu al click fuori + (de)registrazione come menu attivo nel
  // singleton sopra - stessa dipendenza [open] di prima, ora fa anche da
  // coordinazione multi-istanza.
  useEffect(() => {
    if (!open) return;
    activeMenuClose = close;
    document.addEventListener('click', close);
    return () => {
      document.removeEventListener('click', close);
      if (activeMenuClose === close) activeMenuClose = null;
    };
  }, [open, close]);

  return (
    <div
      className="relative shrink-0"
      // preventDefault sul mousedown (non sul click): stesso schema gia'
      // usato dalla toolbar di RichTextEditor.tsx per non far perdere il
      // focus all'editor TipTap quando i suoi bottoni vengono cliccati -
      // senza, il click nativo sposta il focus del browser su questo
      // bottone/le voci del menu, il contenteditable va in blur, e se un
      // chiamante ascolta quel blur per uscire dalla modalita' modifica
      // (RichTextEditor.tsx, onBlurEditor) l'intero menu si smonta A META'
      // CLICK - il suo stesso onClick non arriva mai a scattare (bug
      // verificato con TipTapTableMenu.tsx: il click sul ⋮ non apriva
      // nulla, e disabilitava contemporaneamente l'intera toolbar
      // dell'editor, tornata in sola lettura). Innocuo per gli altri usi di
      // questo componente (NPCsManager.tsx, MonstersManager.tsx, ecc.): non
      // c'e' nessun campo con cui contendere il focus in quei contesti.
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        data-menu-dots="true"
        disabled={disabled}
        aria-expanded={open}
        ref={buttonRef}
        onClick={(e) => {
          e.stopPropagation();
          if (open) { close(); return; }
          onOpen?.();
          // Chiude qualunque altro menu gia' aperto prima di aprire questo.
          if (activeMenuClose) activeMenuClose();
          const rect = buttonRef.current?.getBoundingClientRect();
          // The portal is outside the themed application subtree. Resolve
          // CSS variables at the trigger, not against document.body.
          const computed = getComputedStyle(e.currentTarget);
          const resolveColor = (value: string, fallback: string) => {
            const variable = /^var\((--[\w-]+)\)$/.exec(value.trim());
            return variable ? computed.getPropertyValue(variable[1]).trim() || fallback : value;
          };
          setPopupColors({
            panel: resolveColor(colors.panel, '#171b24'),
            border: resolveColor(colors.border, '#424957'),
            text: resolveColor(colors.text, '#f1ede6'),
            dangerText: computed.getPropertyValue('--dash-danger-menu').trim() ||
             computed.getPropertyValue('--dash-danger-text').trim() ||
             computed.getPropertyValue('--dash-danger-border').trim() || colors.text,
            accent: computed.getPropertyValue('--dash-accent').trim() || colors.border,
          });
          if (rect) setPosition({ top: rect.bottom + 4, left: rect.right - menuWidthPx });
          setOpen(true);
        }}
        className={buttonClassName}
      >
        {iconOrientation === 'horizontal' ? <MoreHorizontal className="h-4 w-4" /> : <MoreVertical className="h-4 w-4" />}
      </button>

      {open && position && createPortal(
        <div
          ref={dropdownRef}
          data-entity-kebab-popup="true"
          onClick={(e) => e.stopPropagation()}
          // Stesso motivo del preventDefault sul contenitore sopra: il
          // dropdown e' un portal a se' (document.body), non un discendente
          // DOM del bottone ⋮ - va protetto separatamente perche' le voci
          // cliccabili al suo interno (es. "Elimina riga") sono altrettanto
          // in grado di causare lo stesso blur-a-meta-click.
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: 'fixed',
            top: position.top,
            left: position.left,
            backgroundColor: popupColors?.panel ?? colors.panel,
            color: popupColors?.text ?? colors.text,
            border: `1px solid ${popupColors?.border ?? colors.border}`,
            borderRadius: 12, padding: 6, width: menuWidthPx,
            boxShadow: '0 16px 40px rgb(0 0 0 / 0.4)',
            zIndex: 1000,
          }}
          className={`z-[1000] ${menuWidthClassName} rounded-xl p-1.5 shadow-2xl`}
        >
          {items.map(item => {
            // aria-disabled invece di disabled nativo: un <button disabled>
            // non emette eventi pointer/focus, quindi il TooltipTrigger di
            // Radix (che si basa su questi) non si attiverebbe mai al
            // passaggio del mouse - stesso motivo per cui qui il click va
            // ignorato in JS (item.disabled ? return) invece che dall'attributo.
            const button = (
              <button
                key={item.key}
                 type="button"
                 aria-disabled={item.disabled}
                 aria-pressed={item.toggleChecked}
                 aria-label={item.toggleChecked === undefined ? undefined : `${item.label}: ${item.toggleChecked ? 'attivo' : 'disattivato'}`}
                 onClick={() => { if (item.disabled) return; item.onClick(); if (!item.keepOpenAfterClick) setOpen(false); }}
                 style={{
                  color: item.danger ? popupColors?.dangerText ?? colors.text : popupColors?.text ?? colors.text,
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                  padding: '8px 12px', borderRadius: 8, textAlign: 'left',
                  backgroundColor: 'transparent', border: 'none', fontSize: 14,
                  lineHeight: '20px', fontFamily: 'inherit',
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-opacity ${
                  item.disabled ? 'cursor-not-allowed opacity-50'
                   : item.danger ? ''
                   : 'hover:opacity-75'
                } ${item.danger ? 'destructive-action' : ''}`}
              >
                 {item.icon} <span className={item.labelClassName}>{item.label}</span>
                 {item.toggleChecked !== undefined && (
                   <span aria-hidden="true" className="ml-auto inline-flex items-center">
                     <span className="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors"
                       style={{ backgroundColor: item.toggleChecked ? popupColors?.accent : popupColors?.panel,
                         borderColor: item.toggleChecked ? popupColors?.accent : popupColors?.border }}>
                       <span className="absolute h-3.5 w-3.5 rounded-full transition-all"
                         style={{ left: item.toggleChecked ? 17 : 2,
                           backgroundColor: item.toggleChecked ? popupColors?.panel : popupColors?.text }} />
                     </span>
                   </span>
                 )}
                 {item.trailing && <span className="ml-auto">{item.trailing}</span>}
              </button>
            );

            if (!item.tooltip) return button;

            return (
              <Tooltip key={item.key}>
                <TooltipTrigger asChild>{button}</TooltipTrigger>
                <TooltipContent side="left">{item.tooltip}</TooltipContent>
              </Tooltip>
            );
          })}
          {footer}
        </div>,
        document.body
      )}
    </div>
  );
}
