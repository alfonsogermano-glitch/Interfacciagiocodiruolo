// Aruba data adapter for the ORIGINAL ChapterManager/ChapterScenesEditor UI.
// Every mutation goes through the authenticated candidate API; no legacy backend.
import {
  listArubaChapters, listArubaScenes, saveArubaChapter, saveArubaScene,
  deleteArubaChapter, deleteArubaScene,
} from './client.mjs';

type Chapter = Record<string, any> & { id: string; nextChapterIds?: string[] };
type Scene = Record<string, any> & { id: string; chapterId: string; sortOrder: number; nextSceneIds?: string[] };

let scopedCampaignId = '';
const fetcher = () => fetch.bind(window);

export async function loadEnvironments(_campaignId?: string): Promise<any[]> {
  return [];
}

export async function loadChapters(campaignId: string): Promise<Chapter[]> {
  scopedCampaignId = campaignId;
  return await listArubaChapters(fetcher(), campaignId) as Chapter[];
}

export async function loadScenes(campaignId: string): Promise<Scene[]> {
  scopedCampaignId = campaignId;
  return await listArubaScenes(fetcher(), campaignId) as Scene[];
}

export async function saveChapter(campaignId: string, chapter: Chapter): Promise<unknown> {
  return await saveArubaChapter(fetcher(), campaignId, chapter);
}

export async function saveScene(campaignId: string, scene: Scene): Promise<unknown> {
  return await saveArubaScene(fetcher(), campaignId, scene);
}

export async function deleteChapter(chapterId: string): Promise<string> {
  const campaignId = scopedCampaignId;
  if (!campaignId) throw new Error('Campagna non caricata');
  const [chapters, scenes] = await Promise.all([
    listArubaChapters(fetcher(), campaignId) as Promise<Chapter[]>,
    listArubaScenes(fetcher(), campaignId) as Promise<Scene[]>,
  ]);
  // The Aruba domain forbids orphan scenes or stale chapter links.
  for (const scene of scenes) {
    if (scene.chapterId === chapterId) await deleteArubaScene(fetcher(), campaignId, scene.id);
  }
  for (const chapter of chapters) {
    if (chapter.id !== chapterId && (chapter.nextChapterIds ?? []).includes(chapterId)) {
      await saveArubaChapter(fetcher(), campaignId, {
        ...chapter,
        nextChapterIds: (chapter.nextChapterIds ?? []).filter(id => id !== chapterId),
      });
    }
  }
  await deleteArubaChapter(fetcher(), campaignId, chapterId);
  return chapterId;
}

export async function deleteScene(campaignId: string, sceneId: string): Promise<string> {
  const scenes = await listArubaScenes(fetcher(), campaignId) as Scene[];
  for (const scene of scenes) {
    if (scene.id !== sceneId && (scene.nextSceneIds ?? []).includes(sceneId)) {
      await saveArubaScene(fetcher(), campaignId, {
        ...scene,
        nextSceneIds: (scene.nextSceneIds ?? []).filter(id => id !== sceneId),
      });
    }
  }
  await deleteArubaScene(fetcher(), campaignId, sceneId);
  return sceneId;
}

export async function reorderScenes(campaignId: string, ordered: Scene[]): Promise<Scene[]> {
  const normalized = ordered.map((scene, sortOrder) => ({ ...scene, sortOrder }));
  for (const scene of normalized) await saveArubaScene(fetcher(), campaignId, scene);
  return normalized;
}
