import photoCatalog from "./photo-catalog.json";
import { PhotoResource } from "~/types/photo-resource";

export type GalleryCollection = {
  key: string;
  title: string;
  /** Label for the page bar's jump links. */
  shortTitle: string;
};

const GALLERY_COLLECTIONS: GalleryCollection[] = [
  { key: "korea-seoul", title: "Korea - Seoul", shortTitle: "Seoul" },
  { key: "korea-jeju", title: "Korea - Jeju", shortTitle: "Jeju" },
  { key: "himeji", title: "Japan - Himeji", shortTitle: "Himeji" },
  { key: "korea-pacific-coast", title: "Korea - Around Gangneung (강릉시)", shortTitle: "Gangneung" },
];

const typedCatalog = photoCatalog as PhotoResource[];

export function getCollections(): GalleryCollection[] {
  return GALLERY_COLLECTIONS;
}

export function getCollectionByKey(collectionKey: string): GalleryCollection | undefined {
  return GALLERY_COLLECTIONS.find((collection) => collection.key === collectionKey);
}

export function getAllPhotos(): PhotoResource[] {
  return typedCatalog;
}

export function getPhotosByCollection(collection: string): PhotoResource[] {
  return typedCatalog.filter((photo) => photo.collection === collection);
}

export function getPhotoBySlug(collection: string, slug: string): PhotoResource | undefined {
  return typedCatalog.find((photo) => photo.collection === collection && photo.id === slug);
}

export function getPhotoPath(photo: PhotoResource): string {
  return `/gallery/collections/${photo.collection}/${photo.id}`;
}

export function getPhotoDisplayName(photo: PhotoResource): string {
  return photo.name.replace(/\.[^/.]+$/, "");
}

export function getPaginatedPhotos(page: number, pageSize: number): PhotoResource[] {
  if (page < 1 || pageSize < 1) {
    return [];
  }

  const startIdx = (page - 1) * pageSize;
  const endIdx = startIdx + pageSize;
  return typedCatalog.slice(startIdx, endIdx);
}
