import { useLocation } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";
import { getImageUrl } from "~/actions/photo-actions";
import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE, SectionNav } from "~/components/page-bar";
import PhotoCollection from "~/components/photo-collection";
import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "~/components/shadow/entrance";
import Shadow from "~/components/shadow/shadow";
import Seo from "~/components/seo";
import {
  getCollections,
  getPaginatedPhotos,
  getPhotoDisplayName,
  getPhotoPath,
  getAllPhotos,
} from "~/data/gallery/catalog";
import { getCanonicalUrl, JsonLdNode, PERSON_ID } from "~/data/seo";
import TimelineLayout from "~/layouts/timeline-layout";

const PAGE_SIZE = 24;

const galleryPhotoList: JsonLdNode = {
  "@type": "ItemList",
  "@id": `${getCanonicalUrl("/gallery")}#photos`,
  name: "Jakob Strobl travel photography",
  numberOfItems: getAllPhotos().length,
  itemListElement: getAllPhotos().map((photo, index) => {
    const photoUrl = getCanonicalUrl(getPhotoPath(photo));

    return {
      "@type": "ListItem",
      position: index + 1,
      url: photoUrl,
      item: {
        "@type": "ImageObject",
        "@id": `${photoUrl}#image`,
        name: getPhotoDisplayName(photo),
        caption: getPhotoDisplayName(photo),
        contentUrl: getImageUrl(photo.r2Key, "full"),
        url: photoUrl,
        creator: { "@id": PERSON_ID },
      },
    };
  }),
};

export default function Gallery() {
  const location = useLocation();
  const pageSize = createMemo(() => {
    const queryPageSize = Number.parseInt(new URLSearchParams(location.search).get("pageSize") ?? "", 10);
    return Number.isFinite(queryPageSize) && queryPageSize > 0 ? queryPageSize : PAGE_SIZE;
  });

  const [currentPage, setCurrentPage] = createSignal(1);
  const visiblePhotos = createMemo(() => {
    const pages = currentPage();
    const paginated = [];

    for (let page = 1; page <= pages; page++) {
      paginated.push(...getPaginatedPhotos(page, pageSize()));
    }

    return paginated;
  });

  const collections = createMemo(() =>
    getCollections()
      .map((collection) => ({
        collection,
        photos: visiblePhotos().filter((photo) => photo.collection === collection.key),
      }))
      .filter(({ photos }) => photos.length > 0),
  );

  const hasMorePhotos = createMemo(() => getPaginatedPhotos(currentPage() + 1, pageSize()).length > 0);

  return (
    <>
      <Seo
        title="Travel Photography | Jakob Strobl"
        description="Travel photography by Jakob Strobl from Seoul, Jeju, Himeji, and Korea's Pacific coast."
        path="/gallery"
        pageType="CollectionPage"
        structuredData={galleryPhotoList}
      />
      <TimelineLayout
        header={{ title: "Travel Photography", subtitle: "Korea and Japan" }}
        nav={
          <SectionNav
            label="Photo collections"
            sections={collections().map(({ collection }) => ({ id: collection.key, label: collection.shortTitle }))}
          />
        }
        content={
          <>
            <For each={collections()}>
              {(group, idx) => (
                <section
                  id={group.collection.key}
                  {...{ [PAGE_SECTION_ATTRIBUTE]: group.collection.key }}
                  aria-label={group.collection.title}
                  class={PAGE_ANCHOR_SCROLL_MARGIN}
                >
                  <Shadow warmupDelayMs={cardEntranceDelay(idx())} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
                    <PhotoCollection collection={group.collection} photos={group.photos} />
                  </Shadow>
                </section>
              )}
            </For>
            <Show when={hasMorePhotos()}>
              <div class="w-full flex justify-center">
                <button
                  type="button"
                  class="px-4 py-2 rounded-sm bg-night-700/70 hover:bg-night-700 transition-colors"
                  onClick={() => setCurrentPage((prev) => prev + 1)}
                >
                  Load more photos
                </button>
              </div>
            </Show>
          </>
        }
      ></TimelineLayout>
    </>
  );
}
