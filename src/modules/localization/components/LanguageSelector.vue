<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { HButton, HSelect } from "@/libs/ui";
import {
  LANGUAGE_OPTIONS,
  type LanguageId,
  isLanguageId,
} from "../LocaleEntities";
import { useLocaleStore } from "../stores/LocaleStore";
import { useLocaleService } from "../LocalizationServiceContainer";
import { useModalService } from "@/modules/master/MasterServiceContainer";
import { t, type LocalizationLocale } from "../locales";

const localeStore = useLocaleStore();
const localeService = useLocaleService();
const modalService = useModalService();

const pendingLanguageId = ref<LanguageId>(localeStore.languageId);

watch(
  () => localeStore.languageId,
  (current) => {
    pendingLanguageId.value = current;
  },
);

const hasUnsavedSelection = computed(
  (): boolean => pendingLanguageId.value !== localeStore.languageId,
);

function renderFor(locale: LocalizationLocale | LanguageId) {
  const target: LocalizationLocale = isLanguageId(locale) ? locale : "en";
  return (key: string, params: Record<string, string> = {}): string =>
    t(key, params, target);
}

function findLabel(locale: LocalizationLocale): string {
  return (
    LANGUAGE_OPTIONS.find((option) => option.id === locale)?.label ??
    (locale as string)
  );
}

async function handleApply(): Promise<void> {
  if (!hasUnsavedSelection.value) return;
  const next = pendingLanguageId.value;
  const previousLanguage = localeStore.languageId;
  const renderPrevious = renderFor(previousLanguage);
  const targetLanguageLabel = findLabel(next);
  const confirmed = await modalService.confirm({
    title: renderPrevious("elements.languageChangeConfirmTitle"),
    message: renderPrevious("elements.languageChangeConfirmMessage", {
      language: targetLanguageLabel,
    }),
    okText: renderPrevious("elements.languageChangeConfirmOk"),
    cancelText: renderPrevious("elements.languageChangeConfirmCancel"),
  });
  if (!confirmed) {
    pendingLanguageId.value = localeStore.languageId;
    return;
  }
  await localeService.select(next);
}
</script>

<template>
  <section
    :aria-label="t('elements.languageTitle')"
    class="mt-6 flex flex-col gap-2"
  >
    <h2 class="text-title-medium font-medium">
      {{ t("elements.languageTitle") }}
    </h2>
    <HSelect
      :model-value="pendingLanguageId"
      :options="[...LANGUAGE_OPTIONS]"
      value-by="id"
      text-by="label"
      :label="t('elements.languageLabel')"
      aria-describedby="language-device-description"
      @update:model-value="
        (value: string) => (pendingLanguageId = value as LanguageId)
      "
    />
    <p
      id="language-device-description"
      class="text-on-surface-variant text-body-small"
    >
      {{ t("elements.languageDeviceDescription") }}
    </p>
    <h-button
      type="button"
      :disabled="!hasUnsavedSelection"
      icon="check"
      class="mt-2"
      @click="handleApply"
    >
      {{ t("elements.languageApplyButton") }}
    </h-button>
  </section>
</template>

<style scoped></style>
