import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { StackIcon as Boxes, FilmSlateIcon as Clapperboard, GitBranchIcon as GitBranch, SquaresFourIcon as LayoutDashboard, MapTrifoldIcon as MapIcon, SidebarSimpleIcon as PanelLeftClose, SidebarSimpleIcon as PanelLeftOpen, PlusIcon as Plus, PencilSimpleIcon as Edit2, FloppyDiskIcon as Save, StarIcon as Star, TrashIcon as Trash2, UploadSimpleIcon as Upload, PathIcon as Waypoints, XIcon as X } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { CAMPAIGN_STORAGE_KEYS } from '../../../src/services/campaign/campaignStorageKeys';
import type { Chapter, ChapterKind } from '../../../src/types/chapter';
import type { Scene } from '../../../src/types/scene';
import {
  loadChapters,
  loadEnvironments,
  loadScenes,
  saveChapter as saveChapterToSupabase,
  saveScene as saveSceneToSupabase,
  deleteChapter as deleteChapterFromSupabase
} from './ArubaChapterEntities';
import { persistenceKey } from './ArubaChapterPersistenceMode';
import { generateUUID } from '../../../src/lib/uuid';
import { uploadArubaChapterMap } from './client.mjs';
import { LEGACY_CHAPTER_STORAGE_KEYS, normalizeLegacyChapterValue } from '../../../src/services/campaign/chapterMigration';
import { ChapterScenesEditor } from './ArubaOriginalChapterScenesEditor';
import { ArubaNarrativeScopeContent as NarrativeScopeContent } from './ArubaNarrativeScopeContent';
import {
  migrateEnvironmentDomainTables,
  normalizeChapterSpatialValue,
  normalizeSceneSpatialValue,
  resolveChapterNavigation
} from '../../../src/services/campaign/spatialDomainMigration';

const CHAPTERS_STORAGE_KEY = CAMPAIGN_STORAGE_KEYS.chapters;
const ACTIVE_CHAPTER_STORAGE_KEY = CAMPAIGN_STORAGE_KEYS.activeChapter;

// Nessun capitolo predefinito: gli utenti costruiscono la propria struttura.

export type ChapterManagerNavigationTarget = {
  tabId: string;
  entityId?: string;
  entityType?: string;
};

interface ChapterManagerProps {
  campaignId?: string;
  storageRefreshKey?: number;
  navigationTarget?: ChapterManagerNavigationTarget | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('Ottimizzazione mappa non riuscita.')),
    'image/webp',
    quality,
  ));
}

// Aruba stores one private WebP per chapter (max 4 MiB, max 4096 px).
async function createChapterMapWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const edge = Math.max(bitmap.width, bitmap.height);
    if (edge < 1) throw new Error('Immagine non valida');
    let blob: Blob | null = null;
    for (const [maxEdge, quality] of [[4096, 0.82], [3072, 0.76], [2048, 0.7]] as const) {
      const scale = Math.min(1, maxEdge / edge);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Elaborazione mappa non disponibile.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await canvasToWebp(canvas, quality);
      if (blob.type === 'image/webp' && blob.size <= 4194304) break;
    }
    if (!blob || blob.type !== 'image/webp' || blob.size > 4194304) {
      throw new Error('Mappa troppo complessa per l’ottimizzazione');
    }
    return blob;
  } finally {
    bitmap.close();
  }
}

function readStoredChapters(key: string): Chapter[] {
  try {
    const raw = window.localStorage.getItem(persistenceKey(key));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeLegacyChapterValue(parsed) : [];
  } catch {
    return [];
  }
}

function getKindLabel(kind: ChapterKind): string {
  switch (kind) {
    case 'intro':
      return 'Introduttivo';
    case 'final':
      return 'Finale';
    default:
      return 'Standard';
  }
}

export function ChapterManager({
  campaignId: providedCampaignId = '',
  storageRefreshKey = 0,
  navigationTarget = null
}: ChapterManagerProps) {
  const campaignId = providedCampaignId;
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(
    () => {
      if (typeof window === 'undefined') {
        return null;
      }

      return window.localStorage.getItem(persistenceKey(ACTIVE_CHAPTER_STORAGE_KEY))
        ?? window.localStorage.getItem(persistenceKey(LEGACY_CHAPTER_STORAGE_KEYS.activeChapter))
        ?? null;
    }
  );

  const [isEditing, setIsEditing] = useState(false);
  const [chapterDraft, setChapterDraft] = useState<Chapter | null>(null);
  const [isUploadingMap, setIsUploadingMap] = useState(false);
  const [pendingMapPreviewUrl, setPendingMapPreviewUrl] = useState<string | null>(null);
  const [mapUploadDialogOpen, setMapUploadDialogOpen] = useState(false);
  const [mapDragActive, setMapDragActive] = useState(false);
  const mapFileInputRef = useRef<HTMLInputElement>(null);
  const pendingMapUploadRef = useRef<{ chapterId: string; blob: Blob; fileName: string } | null>(null);
  const pendingMapPreviewUrlRef = useRef<string | null>(null);
  const mapUploadGenerationRef = useRef(0);
  const [activePanel, setActivePanel] = useState<'overview' | 'map' | 'content' | 'scenes' | 'flow'>('overview');
  const [chapterListCollapsed, setChapterListCollapsed] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [loadedChapters, loadedEnvironments, loadedScenes] = await Promise.all([
          loadChapters(campaignId),
          loadEnvironments(campaignId).catch(error => {
            console.error('Errore caricamento luoghi legacy:', error);
            return [];
          }),
          loadScenes(campaignId).catch(error => {
            console.error('Errore caricamento scene:', error);
            return [] as Scene[];
          })
        ]);
        const legacyChapters = readStoredChapters(LEGACY_CHAPTER_STORAGE_KEYS.chapters);
        const relevantLegacyChapters = legacyChapters.filter(chapter => chapter.campaignId === campaignId);
        const legacyById = new Map(relevantLegacyChapters.map(chapter => [chapter.id, chapter]));
        const migratedChapters = loadedChapters.map(chapter => {
          const normalized = normalizeLegacyChapterValue(chapter);
          const legacy = legacyById.get(chapter.id);
          return normalizeChapterSpatialValue({
            ...normalized,
            kind: legacy?.kind ?? normalized.kind ?? 'standard',
            isActive: legacy?.isActive ?? normalized.isActive ?? false,
            nextChapterIds: legacy?.nextChapterIds ?? normalized.nextChapterIds ?? [],
            createdAt: normalized.createdAt ?? new Date().toISOString(),
            updatedAt: normalized.updatedAt ?? normalized.createdAt ?? new Date().toISOString(),
          });
        });
        const loadedIds = new Set(migratedChapters.map(chapter => chapter.id));
        migratedChapters.push(...relevantLegacyChapters.filter(chapter => !loadedIds.has(chapter.id)));

        // Cutover lato client: le Environment diventano Capitoli/Scene senza
        // rimuovere la conservazione di compatibilità (le righe luogo restano
        // intatte in storage/DB e vengono rileggute al prossimo caricamento).
        const loadedSceneIds = new Set(loadedScenes.map(scene => scene.id));
        const campaignEnvironments = loadedEnvironments.filter(
          environment => !environment.campaignId || environment.campaignId === campaignId
        );
        const tables = migrateEnvironmentDomainTables({
          chapters: migratedChapters,
          scenes: loadedScenes,
          environments: campaignEnvironments,
        });
        const mergedChapters = (tables.chapters ?? []).map(row =>
          normalizeChapterSpatialValue(row as Chapter)
        );
        const mergedScenes = (tables.scenes ?? []).map(row =>
          normalizeSceneSpatialValue(row as Scene)
        );
        setChapters(mergedChapters);

        const createdChapters = mergedChapters.filter(chapter => !loadedIds.has(chapter.id));
        const createdScenes = mergedScenes.filter(scene => !loadedSceneIds.has(scene.id));
        if (createdChapters.length || createdScenes.length || relevantLegacyChapters.length) {
          // Con capitoli legacy da fondere si risalvano tutti (arricchiscono i
          // capitoli esistenti con kind/isActive/nextChapterIds); altrimenti
          // solo i nuovi capitoli/scene prodotti dalla conversione.
          const chaptersToPersist = relevantLegacyChapters.length ? mergedChapters : createdChapters;
          await Promise.all([
            ...chaptersToPersist.map(chapter => saveChapterToSupabase(campaignId, chapter)),
            ...createdScenes.map(scene => saveSceneToSupabase(campaignId, scene)),
          ]);
        }
        if (relevantLegacyChapters.length) {
          const remainingLegacy = legacyChapters.filter(chapter => chapter.campaignId !== campaignId);
          if (remainingLegacy.length) {
            window.localStorage.setItem(persistenceKey(LEGACY_CHAPTER_STORAGE_KEYS.chapters), JSON.stringify(remainingLegacy));
          } else {
            window.localStorage.removeItem(persistenceKey(LEGACY_CHAPTER_STORAGE_KEYS.chapters));
          }
        }
      } catch (error) {
        console.error('Errore caricamento capitoli da Supabase:', error);

        try {
          const stored = readStoredChapters(CHAPTERS_STORAGE_KEY);
          setChapters(stored.length ? stored : readStoredChapters(LEGACY_CHAPTER_STORAGE_KEYS.chapters));
        } catch (localError) {
          console.error('Errore caricamento capitoli da localStorage:', localError);
          setChapters([]);
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [campaignId, storageRefreshKey]);

  useEffect(() => {
    if (isLoading) return;

    try {
      window.localStorage.setItem(
        persistenceKey(CHAPTERS_STORAGE_KEY),
        JSON.stringify(chapters)
      );
    } catch (error) {
      console.error('Errore nel salvataggio dei capitoli su localStorage:', error);
    }
  }, [chapters, isLoading]);

  const filteredChapters = useMemo(() => {
    return chapters.filter(chapter => chapter.campaignId === campaignId);
  }, [chapters, campaignId]);

  const selectedChapter =
    filteredChapters.find(chapter => chapter.id === selectedChapterId)
    ?? null;
  const isChapterDirty = !!selectedChapter && !!chapterDraft
    && JSON.stringify(chapterDraft) !== JSON.stringify(selectedChapter);

  useEffect(() => {
    if (!isChapterDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isChapterDirty]);

  const clearPendingMap = () => {
    pendingMapUploadRef.current = null;
    mapUploadGenerationRef.current += 1;
    if (pendingMapPreviewUrlRef.current) {
      URL.revokeObjectURL(pendingMapPreviewUrlRef.current);
      pendingMapPreviewUrlRef.current = null;
    }
    setPendingMapPreviewUrl(null);
    setIsUploadingMap(false);
    setMapUploadDialogOpen(false);
    setMapDragActive(false);
  };

  useEffect(() => {
    if (!mapUploadDialogOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMapUploadDialogOpen(false);
        setMapDragActive(false);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [mapUploadDialogOpen]);

  useEffect(() => () => {
    if (pendingMapPreviewUrlRef.current) {
      URL.revokeObjectURL(pendingMapPreviewUrlRef.current);
      pendingMapPreviewUrlRef.current = null;
    }
  }, []);

  const discardChapterDraft = () => {
    clearPendingMap();
    setChapterDraft(null);
    setIsEditing(false);
  };

  const confirmDiscardChapterDraft = () => !isChapterDirty
    || window.confirm('Le modifiche non salvate andranno perse. Continuare?');

  const beginChapterEditing = () => {
    if (!selectedChapter) return;
    clearPendingMap();
    setChapterDraft(structuredClone(selectedChapter));
    setIsEditing(true);
  };

  const saveChapterDraft = async () => {
    if (!chapterDraft) return;
    const pendingMap = pendingMapUploadRef.current;
    setIsUploadingMap(Boolean(pendingMap && pendingMap.chapterId === chapterDraft.id));
    try {
      let nextChapter = chapterDraft;
      if (pendingMap && pendingMap.chapterId === nextChapter.id) {
        const updated = await uploadArubaChapterMap(
          fetch.bind(window), campaignId, nextChapter.id, pendingMap.blob, pendingMap.fileName,
        );
        nextChapter = {
          ...nextChapter,
          mapUrl: updated.mapUrl,
          mapMetadata: updated.mapMetadata,
          updatedAt: nowIso(),
        };
      }
      if (nextChapter.isActive && !selectedChapter?.isActive) await setActiveChapter(nextChapter.id);
      await updateChapter(nextChapter);
      clearPendingMap();
      setChapterDraft(null);
      setIsEditing(false);
      toast.success('Capitolo salvato.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Salvataggio capitolo non riuscito.');
    } finally {
      setIsUploadingMap(false);
    }
  };

  const cancelChapterEditing = () => {
    if (!confirmDiscardChapterDraft()) return;
    discardChapterDraft();
  };

  const changePanel = (panel: typeof activePanel) => {
    if (panel === activePanel) return;
    if (isEditing) {
      if (!confirmDiscardChapterDraft()) return;
      discardChapterDraft();
    }
    setActivePanel(panel);
  };

  const handleMapFile = async (file: File | null) => {
    if (!file || !chapterDraft) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Seleziona un file immagine valido.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast.error('La mappa non può superare 50 MB.');
      return;
    }

    const targetChapterId = chapterDraft.id;
    const generation = ++mapUploadGenerationRef.current;
    setIsUploadingMap(true);
    try {
      const blob = await createChapterMapWebp(file);
      if (generation !== mapUploadGenerationRef.current) return;
      // Keep the WebP bytes in memory until the explicit Save action. The
      // deterministic private URL updates only this draft, so cancelling never
      // replaces an existing saved map on the server.
      const mapUrl = `/vtt/campaigns/${campaignId}/chapter-maps/${targetChapterId}/content`;
      if (pendingMapPreviewUrlRef.current) URL.revokeObjectURL(pendingMapPreviewUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      pendingMapPreviewUrlRef.current = previewUrl;
      setPendingMapPreviewUrl(previewUrl);
      pendingMapUploadRef.current = { chapterId: targetChapterId, blob, fileName: file.name };
      setChapterDraft(current => current && current.id === targetChapterId ? {
        ...current,
        mapUrl,
        mapMetadata: {
          ...current.mapMetadata,
          imageUrl: mapUrl,
          displayUrl: mapUrl,
          previewUrl: mapUrl,
          source: 'upload',
          fileName: file.name,
        },
        updatedAt: new Date().toISOString(),
      } : current);
      toast.success('Mappa pronta. Premi Salva modifiche per confermare.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Caricamento mappa non riuscito.');
    } finally {
      if (generation === mapUploadGenerationRef.current) setIsUploadingMap(false);
      if (mapFileInputRef.current) mapFileInputRef.current.value = '';
    }
  };

  const closeMapUploadDialog = () => {
    setMapUploadDialogOpen(false);
    setMapDragActive(false);
  };

  const chooseMapFile = (file: File | null) => {
    if (!file) return;
    closeMapUploadDialog();
    void handleMapFile(file);
  };

  const handleMapDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setMapDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    const file = files.find(candidate => candidate.type.startsWith('image/')) ?? files[0] ?? null;
    if (!file) {
      toast.error('Trascina un file immagine valido.');
      return;
    }
    chooseMapFile(file);
  };

  const removeDraftMap = () => {
    clearPendingMap();
    setChapterDraft(current => current ? {
      ...current,
      mapUrl: null,
      mapMetadata: {
        ...current.mapMetadata,
        imageUrl: null,
        displayUrl: null,
        previewUrl: null,
        fileName: null,
        source: undefined,
      },
      updatedAt: nowIso(),
    } : current);
    toast.success('Mappa rimossa dalla bozza. Premi Salva modifiche per confermare.');
  };

  // Navigazione dagli archivi (Mostri/Archivio Oggetti): accetta sia target
  // "chapter" sia target legacy "environment", mappando i vecchi ID tramite i
  // marker persistiti della migrazione (sourceEnvironment).
  useEffect(() => {
    if (!navigationTarget) return;
    if (navigationTarget.tabId !== 'chapters') return;
    if (navigationTarget.entityType !== 'chapter' && navigationTarget.entityType !== 'environment') return;
    if (!navigationTarget.entityId) return;

    const target = resolveChapterNavigation(navigationTarget.entityId, filteredChapters);
    if (!target) return;

    clearPendingMap();
    setSelectedChapterId(target.id);
    setIsEditing(false);
    setChapterDraft(null);
    setActivePanel('overview');
  }, [navigationTarget, filteredChapters]);

  useEffect(() => {
    if (!selectedChapterId) {
      return;
    }

    try {
      window.localStorage.setItem(
        persistenceKey(ACTIVE_CHAPTER_STORAGE_KEY),
        selectedChapterId
      );
      window.localStorage.removeItem(persistenceKey(LEGACY_CHAPTER_STORAGE_KEYS.activeChapter));
    } catch (error) {
      console.error('Errore nel salvataggio del capitolo attivo:', error);
    }
  }, [selectedChapterId]);

  const addChapter = async () => {
    clearPendingMap();
    const timestamp = nowIso();

    const newChapter: Chapter = normalizeChapterSpatialValue({
      id: generateUUID(),
      campaignId,
      title: 'Nuovo Capitolo',
      description: '',
      notes: '',
      kind: 'standard',
      isActive: filteredChapters.length === 0,
      nextChapterIds: [],
      createdAt: timestamp,
      updatedAt: timestamp,
      mapUrl: null,
      mapMetadata: { imageUrl: null, gridVisible: true, gridColumns: 20, gridRows: 20 },
      locationMetadata: {},
    });

    setChapters(prev => {
      const next = [...prev, newChapter];

      if (newChapter.isActive) {
        return next.map(chapter => ({
          ...chapter,
          isActive: chapter.id === newChapter.id
        }));
      }

      return next;
    });

    setSelectedChapterId(newChapter.id);
    setChapterDraft(structuredClone(newChapter));
    setIsEditing(true);

    try {
      await saveChapterToSupabase(campaignId, newChapter);
    } catch (error) {
      console.error('Errore salvataggio capitolo su Supabase:', error, newChapter);
    }
  };

  const updateChapter = async (updatedChapter: Chapter) => {
    const nextChapter = {
      ...updatedChapter,
      updatedAt: nowIso()
    };

    try {
      await saveChapterToSupabase(campaignId, nextChapter);
    } catch (error) {
      console.error('Errore aggiornamento capitolo su Supabase:', error, nextChapter);
      throw error;
    }

    setChapters(prev =>
      prev.map(chapter =>
        chapter.id === nextChapter.id ? nextChapter : chapter
      )
    );
  };

  const deleteChapter = async (id: string) => {
  if (!confirm('Eliminare questo capitolo?')) {
    return;
  }

  let fallbackId: string | null = null;

  setChapters(prev => {
    let next = prev.filter(chapter => chapter.id !== id);

    const stillHasActive = next.some(chapter => chapter.isActive);

    if (!stillHasActive && next.length > 0) {
      next = next.map((chapter, index) => ({
        ...chapter,
        isActive: index === 0,
        updatedAt: index === 0 ? nowIso() : chapter.updatedAt
      }));
    }

    fallbackId = next.find(chapter => chapter.campaignId === campaignId)?.id ?? null;

    return next.map(chapter => ({
      ...chapter,
      nextChapterIds: (chapter.nextChapterIds ?? []).filter(
        nextId => nextId !== id
      )
    }));
  });

  if (selectedChapterId === id) {
    setSelectedChapterId(fallbackId);
    setIsEditing(false);
    setChapterDraft(null);
  }

  try {
    await deleteChapterFromSupabase(id);
  } catch (error) {
    console.error('Errore eliminazione capitolo da Supabase:', error);
  }
};

  const setActiveChapter = async (id: string) => {
    const updatedChapters = chapters.map(chapter => ({
      ...chapter,
      isActive: chapter.id === id,
      updatedAt: chapter.id === id ? nowIso() : chapter.updatedAt
    }));

    setChapters(updatedChapters);
    setSelectedChapterId(id);

    // Save all affected chapters to Supabase
    for (const chapter of updatedChapters) {
      try {
        await saveChapterToSupabase(campaignId, chapter);
      } catch (error) {
        console.error('Errore aggiornamento capitolo attivo su Supabase:', error, chapter);
      }
    }
  };

  const toggleNextChapter = (targetId: string) => {
    if (!selectedChapter) {
      return;
    }

    const source = chapterDraft ?? selectedChapter;
    const currentNext = source.nextChapterIds ?? [];

    const alreadyLinked = currentNext.includes(targetId);

    const updatedChapter: Chapter = {
      ...source,
      nextChapterIds: alreadyLinked
        ? currentNext.filter(id => id !== targetId)
        : [...currentNext, targetId]
    };

    setChapterDraft(updatedChapter);
  };

  return (
    <div className={`grid gap-4 ${chapterListCollapsed ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[220px_minmax(0,1fr)]'}`}>
      <div className={`${chapterListCollapsed ? 'hidden' : 'block'} sticky top-4 max-h-[calc(100vh-7rem)] self-start space-y-2 overflow-y-auto pr-1`}>
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--dash-text-strong)]">Capitoli</h2>
            <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--dash-muted)]">{filteredChapters.length} totali</p>
          </div>

          <button
            onClick={addChapter}
            aria-label="Nuovo capitolo"
            title="Nuovo capitolo"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--dash-border)] bg-[var(--dash-panel)] text-[var(--dash-text)] transition-colors hover:border-[var(--dash-accent)] hover:text-[var(--dash-text-strong)]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1">
          {filteredChapters.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--dash-border-soft)] bg-[var(--dash-surface)] px-3 py-5 text-center">
              <GitBranch className="mx-auto mb-2 h-6 w-6 text-[var(--dash-muted)]" />
              <p className="text-xs text-[var(--dash-muted)]">Nessun capitolo</p>
            </div>
          ) : (
            filteredChapters.map(chapter => (
              <button
                type="button"
                key={chapter.id}
                onClick={() => {
                  if (chapter.id === selectedChapterId) return;
                  if (!confirmDiscardChapterDraft()) return;
                  discardChapterDraft();
                  setSelectedChapterId(chapter.id);
                  setActivePanel('overview');
                }}
                className={`relative w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  selectedChapterId === chapter.id
                    ? 'border-[var(--dash-accent)] bg-[var(--dash-panel)] shadow-[inset_3px_0_0_var(--dash-accent)]'
                    : 'border-[var(--dash-border-soft)] bg-[var(--dash-surface)] hover:border-[var(--dash-accent)]'
                }`}
              >
                <h3 className="truncate pr-2 text-sm font-medium text-[var(--dash-text-strong)]">{chapter.title}</h3>
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--dash-muted)]">
                  <span>{getKindLabel(chapter.kind)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{(chapter.nextChapterIds ?? []).length} uscite</span>
                  {chapter.isActive && <><span aria-hidden="true">·</span><span className="text-[var(--dash-accent-2)]">Attivo</span></>}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="min-w-0">
        {selectedChapter ? (
          <div className="rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] p-6">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-[var(--dash-text-strong)]">
                  {selectedChapter.title}
                </h2>
                <p className="mt-1 text-sm text-[var(--dash-text)]">
                  {getKindLabel(selectedChapter.kind)}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  data-chapter-list-toggle
                  onClick={() => setChapterListCollapsed(collapsed => !collapsed)}
                  aria-label={chapterListCollapsed ? 'Mostra elenco Capitoli' : 'Nascondi elenco Capitoli'}
                  title={chapterListCollapsed ? 'Mostra elenco Capitoli' : 'Nascondi elenco Capitoli'}
                  className="rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-2 text-[var(--dash-muted)] transition-colors hover:border-[var(--dash-accent)] hover:text-[var(--dash-text-strong)]"
                >
                  {chapterListCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                </button>
                {isEditing ? <>
                  <button type="button" onClick={() => void saveChapterDraft()} disabled={!isChapterDirty || isUploadingMap} aria-label="Salva modifiche Capitolo" title="Salva modifiche" className="rounded-md border border-[var(--dash-accent)] bg-[var(--dash-accent)] p-2 text-[var(--dash-text-strong)] transition-colors hover:bg-[var(--dash-accent-2)] disabled:cursor-not-allowed disabled:opacity-40"><Save className="h-4 w-4" /></button>
                  <button type="button" onClick={cancelChapterEditing} aria-label="Annulla modifiche Capitolo" title="Annulla modifiche" className="rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-2 text-[var(--dash-muted)] transition-colors hover:border-[var(--dash-danger-border)] hover:text-[var(--dash-danger-text)]"><X className="h-4 w-4" /></button>
                </> : <button
                  onClick={beginChapterEditing}
                  aria-label="Modifica Capitolo"
                  title="Modifica Capitolo"
                  className="rounded-md border border-[var(--dash-accent)] bg-[var(--dash-accent)] p-2 text-[var(--dash-text-strong)] transition-colors hover:bg-[var(--dash-accent-2)]"
                >
                  <Edit2 className="h-4 w-4" />
                </button>}

                <button
  onClick={() => deleteChapter(selectedChapter.id)}
  aria-label="Elimina Capitolo"
  title="Elimina Capitolo"
  className="rounded-md border border-[var(--dash-danger-border)] bg-[var(--dash-danger-bg)] p-2 text-[var(--dash-danger-text)] transition-colors hover:bg-[var(--dash-danger-hover)]"
>
  <Trash2 className="h-4 w-4" />
</button>
              </div>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-2 border-b border-[var(--dash-border-soft)] pb-4 sm:grid-cols-5">
              {([
                ['overview', 'Panoramica', LayoutDashboard],
                ['map', 'Mappa', MapIcon],
                ['content', 'Contenuti', Boxes],
                ['scenes', 'Scene', Clapperboard],
                ['flow', 'Diramazioni', Waypoints],
              ] as const).map(([id, label, Icon]) => (
                <button key={id} type="button" onClick={() => changePanel(id)} className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs transition-colors ${activePanel === id ? 'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]' : 'border-[var(--dash-border-soft)] bg-[var(--dash-panel)] text-[var(--dash-muted)] hover:border-[var(--dash-accent)] hover:text-[var(--dash-text)]'}`}>
                  <Icon className="h-4 w-4" />{label}
                </button>
              ))}
            </div>

            {isEditing && chapterDraft ? (
              <div className="space-y-4">
                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <label className="mb-2 block text-[var(--dash-text)]">Titolo</label>
                  <input
                    type="text"
                    value={chapterDraft.title}
                    onChange={e => setChapterDraft({ ...chapterDraft, title: e.target.value })}
                    className="w-full rounded px-3 py-2 border-2 border-[var(--dash-border)] bg-[var(--dash-input)] text-[var(--dash-text)]"
                  />
                </div>

                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <label className="mb-2 block text-[var(--dash-text)]">Descrizione</label>
                  <textarea
                    value={chapterDraft.description}
                    onChange={e => setChapterDraft({ ...chapterDraft, description: e.target.value })}
                    className="w-full h-28 resize-none rounded px-3 py-2 border-2 border-[var(--dash-border)] bg-[var(--dash-input)] text-[var(--dash-text)]"
                  />
                </div>

                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <label className="mb-2 block text-[var(--dash-text)]">Note GM</label>
                  <textarea
                    value={chapterDraft.notes}
                    onChange={e => setChapterDraft({ ...chapterDraft, notes: e.target.value })}
                    className="w-full h-28 resize-none rounded px-3 py-2 border-2 border-[var(--dash-border)] bg-[var(--dash-input)] text-[var(--dash-text)]"
                  />
                </div>

                <div className={`${activePanel === 'map' ? '' : 'hidden'} rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-4`}>
                  <div className="mb-3 text-sm uppercase tracking-[0.08em] text-[var(--dash-accent-2)]">Mappa generale del capitolo</div>
                  <label className="block text-sm text-[var(--dash-text)]">URL immagine mappa<input value={chapterDraft.mapMetadata.source === 'upload' ? '' : chapterDraft.mapUrl ?? ''} placeholder="https://..." onChange={e => setChapterDraft({ ...chapterDraft, mapUrl: e.target.value || null, mapMetadata: { ...chapterDraft.mapMetadata, imageUrl: e.target.value || null, displayUrl: null, previewUrl: null, source: 'url', fileName: null } })} className="mt-1 w-full rounded border-2 border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2" /></label>
                  <div className="mt-3 flex flex-wrap items-center gap-2"><input ref={mapFileInputRef} type="file" accept="image/*" className="hidden" onChange={event => { const file = event.target.files?.[0] ?? null; if (file) chooseMapFile(file); }} /><button type="button" disabled={isUploadingMap} onClick={() => setMapUploadDialogOpen(true)} className="inline-flex items-center gap-2 rounded-md border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-sm text-[var(--dash-text)] hover:border-[var(--dash-accent)] disabled:opacity-50"><Upload className="h-4 w-4" />{isUploadingMap ? 'Caricamento...' : 'Scegli file dal PC'}</button>{(pendingMapPreviewUrl || chapterDraft.mapUrl) && <button type="button" disabled={isUploadingMap} onClick={removeDraftMap} className="inline-flex items-center gap-2 rounded-md border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-sm text-[var(--dash-text)] hover:border-red-400/60 hover:text-red-200 disabled:opacity-50"><Trash2 className="h-4 w-4" />Rimuovi mappa</button>}<span className="text-xs text-[var(--dash-muted)]">Immagini fino a 50 MB</span></div>
                  {(chapterDraft.mapMetadata.fileName || pendingMapPreviewUrl) && <p className="mt-2 truncate text-xs text-[var(--dash-muted)]" title={chapterDraft.mapMetadata.fileName ?? undefined}>{pendingMapPreviewUrl ? 'Bozza in attesa di salvataggio' : chapterDraft.mapMetadata.fileName}</p>}
                  {(pendingMapPreviewUrl || chapterDraft.mapUrl) ? <div className="mt-3 overflow-hidden rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-input)] p-2"><img src={pendingMapPreviewUrl ?? chapterDraft.mapUrl ?? undefined} alt="Anteprima mappa del capitolo" className="max-h-80 w-full rounded object-contain" /></div> : <p className="mt-3 rounded-lg border border-dashed border-[var(--dash-border-soft)] px-3 py-4 text-center text-xs text-[var(--dash-muted)]">Nessuna mappa caricata.</p>}
                </div>

                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <label className="mb-2 block text-[var(--dash-text)]">Tipo Capitolo</label>
                  <select
                    value={chapterDraft.kind}
                    onChange={e => setChapterDraft({ ...chapterDraft, kind: e.target.value as ChapterKind })}
                    className="w-full rounded px-3 py-2 border-2 border-[var(--dash-border)] bg-[var(--dash-input)] text-[var(--dash-text)]"
                  >
                    <option value="intro">Introduttivo</option>
                    <option value="standard">Standard</option>
                    <option value="final">Finale</option>
                  </select>
                </div>

                <div className={`${activePanel === 'overview' ? '' : 'hidden'} rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-4`}>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-sm uppercase tracking-[0.08em] text-[var(--dash-accent-2)]">
                      Capitolo attivo
                    </div>

                    <button
                      type="button"
                      onClick={() => setChapterDraft({ ...chapterDraft, isActive: true })}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                        chapterDraft.isActive
                          ? 'border-[var(--dash-accent)] bg-[var(--dash-accent)] text-[var(--dash-text-strong)]'
                          : 'border-[var(--dash-border-soft)] bg-[var(--dash-panel)] text-[var(--dash-text)] hover:bg-[var(--dash-surface-2)]'
                      }`}
                    >
                      <Star className="h-4 w-4" />
                      {chapterDraft.isActive
                        ? 'Già attivo'
                        : 'Imposta come attivo'}
                    </button>
                  </div>
                </div>

                <div className={`${activePanel === 'flow' ? '' : 'hidden'} rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-4`}>
                  <div className="mb-3 text-sm uppercase tracking-[0.08em] text-[var(--dash-accent-2)]">
                    Possibili capitoli successivi
                  </div>

                  <div className="space-y-2">
                    {filteredChapters
                      .filter(chapter => chapter.id !== selectedChapter.id)
                      .map(chapter => (
                        <label
                          key={chapter.id}
                          className="flex items-center gap-2 text-sm text-[var(--dash-text-strong)]"
                        >
                          <input
                            type="checkbox"
                            checked={(chapterDraft.nextChapterIds ?? []).includes(chapter.id)}
                            onChange={() => toggleNextChapter(chapter.id)}
                            className="h-4 w-4 accent-[var(--dash-accent)]"
                          />
                          <span>
                            {chapter.title} ·{' '}
                            <span className="text-[var(--dash-accent-2)]">
                              {getKindLabel(chapter.kind)}
                            </span>
                          </span>
                        </label>
                      ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <h3 className="mb-2 text-[var(--dash-text)]">Descrizione</h3>
                  <p className="text-[var(--dash-muted)]">
                    {selectedChapter.description || 'Nessuna descrizione'}
                  </p>
                </div>

                <div className={activePanel === 'overview' ? '' : 'hidden'}>
                  <h3 className="mb-2 text-[var(--dash-text)]">Note GM</h3>
                  <p className="text-[var(--dash-muted)]">
                    {selectedChapter.notes || 'Nessuna nota'}
                  </p>
                </div>

                <div className={activePanel === 'map' ? '' : 'hidden'}>
                  <h3 className="mb-2 text-[var(--dash-text)]">Mappa generale</h3>
                  {selectedChapter.mapUrl ? <img src={selectedChapter.mapMetadata.previewUrl ?? selectedChapter.mapUrl} alt={`Mappa di ${selectedChapter.title}`} className="max-h-80 w-full rounded-lg border border-[var(--dash-border)] bg-[var(--dash-input)] object-contain" /> : <p className="text-[var(--dash-muted)]">Nessuna mappa assegnata.</p>}
                </div>

                <div className={`${activePanel === 'overview' ? '' : 'hidden'} rounded-lg border border-[var(--dash-border)] bg-[var(--dash-input)] p-4`}>
                  <h3 className="mb-2 text-[var(--dash-text)]">Stato</h3>
                  <p className="text-[var(--dash-muted)]">
                    {selectedChapter.isActive
                      ? 'Questo è il capitolo attualmente attivo.'
                      : 'Capitolo disponibile ma non attivo.'}
                  </p>
                </div>

                <div className={`${activePanel === 'flow' ? '' : 'hidden'} rounded-lg border border-[var(--dash-border)] bg-[var(--dash-input)] p-4`}>
                  <h3 className="mb-2 text-[var(--dash-text)]">Prossimi capitoli</h3>

                  {(selectedChapter.nextChapterIds ?? []).length === 0 ? (
                    <p className="text-[var(--dash-muted)]">
                      Nessuna diramazione definita.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-[var(--dash-muted)]">
                      {(selectedChapter.nextChapterIds ?? []).map(nextId => {
                        const nextChapter = filteredChapters.find(
                          chapter => chapter.id === nextId
                        );

                        return (
                          <li key={nextId}>
                            • {nextChapter?.title ?? 'Capitolo rimosso'}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
            <div className={activePanel === 'content' ? 'mt-2' : 'hidden'}>
              <NarrativeScopeContent campaignId={campaignId} chapterId={selectedChapter.id} />
            </div>
            <div className={activePanel === 'scenes' ? '' : 'hidden'}>
              <ChapterScenesEditor key={selectedChapter.id} campaignId={campaignId} chapter={selectedChapter} />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-surface)] p-12 text-center">
            {chapterListCollapsed && <button type="button" data-chapter-list-toggle onClick={() => setChapterListCollapsed(false)} aria-label="Mostra elenco Capitoli" className="mx-auto mb-4 rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-2 text-[var(--dash-muted)]"><PanelLeftOpen className="h-4 w-4" /></button>}
            <GitBranch className="mx-auto mb-4 h-16 w-16 text-[var(--dash-muted)]" />
            <div className="text-xs uppercase tracking-[0.16em] text-[var(--dash-accent-2)]">
              Nessun capitolo selezionato
            </div>
            <h3 className="mt-2 text-xl font-semibold text-[var(--dash-text-strong)]">
              Seleziona un capitolo
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--dash-text)]">
              Apri un capitolo esistente oppure crea il primo blocco narrativo della campagna.
            </p>
          </div>
        )}
      </div>
      {mapUploadDialogOpen && chapterDraft && (
        <div
          className="fixed inset-0 z-[10070] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onDragOver={event => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onDrop={event => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={closeMapUploadDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="aruba-map-upload-title"
            data-map-upload-dialog="true"
            className="w-full max-w-lg rounded-2xl border border-[var(--dash-border)] bg-[var(--dash-panel)] p-5 text-[var(--dash-text)] shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-[0.14em] text-[var(--dash-accent-2)]">Mappa del capitolo</div>
                <h3 id="aruba-map-upload-title" className="mt-1 text-lg font-semibold text-[var(--dash-text-strong)]">Carica mappa dal PC</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dash-muted)]">Trascina qui un'immagine oppure scegli un file. La mappa resterà in bozza finché non premi Salva modifiche.</p>
              </div>
              <button type="button" onClick={closeMapUploadDialog} aria-label="Chiudi finestra caricamento mappa" className="rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-input)] p-2 text-[var(--dash-muted)] transition-colors hover:border-[var(--dash-accent)] hover:text-[var(--dash-text-strong)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              data-map-upload-dropzone="true"
              onDragEnter={event => {
                event.preventDefault();
                event.stopPropagation();
                setMapDragActive(true);
              }}
              onDragOver={event => {
                event.preventDefault();
                event.stopPropagation();
                event.dataTransfer.dropEffect = 'copy';
                setMapDragActive(true);
              }}
              onDragLeave={event => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMapDragActive(false);
              }}
              onDrop={event => {
                event.stopPropagation();
                handleMapDrop(event);
              }}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${mapDragActive ? 'border-[var(--dash-accent)] bg-[var(--dash-accent)]/10' : 'border-[var(--dash-border)] bg-[var(--dash-input)]'}`}
            >
              <Upload className="mx-auto h-8 w-8 text-[var(--dash-accent-2)]" />
              <p className="mt-3 text-sm font-medium text-[var(--dash-text-strong)]">Trascina l'immagine qui</p>
              <p className="mt-1 text-xs text-[var(--dash-muted)]">PNG, JPG, WebP o altro formato immagine • massimo 50 MB • viene convertita in WebP privato</p>
              <button type="button" onClick={() => mapFileInputRef.current?.click()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[var(--dash-accent)] bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-[var(--dash-text-strong)] transition-colors hover:bg-[var(--dash-accent-2)]">
                <Upload className="h-4 w-4" />Scegli file dal PC
              </button>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={closeMapUploadDialog} className="rounded-md border border-[var(--dash-border)] bg-[var(--dash-input)] px-3 py-2 text-sm text-[var(--dash-text)] transition-colors hover:border-[var(--dash-accent)]">
                Annulla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
