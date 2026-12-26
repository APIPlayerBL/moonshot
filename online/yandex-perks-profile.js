// Only the opt-in, named Yandex checkout review build imports this adapter.
import { createYandexLifecycle } from './yandex.js';
import { createYandexPurchases } from './yandex-purchases.js';
import { mountPlatformPerkStore } from '../platform-perks.js';

let profile;
export function beginYandexProfile() {
  profile ??= createYandexLifecycle({
    createSession({ setPaused, canInteract }) {
      const controller = createYandexPurchases({
        productIds: __MOONSHOT_REVIEW_PRODUCT_IDS__,
        setCheckoutPaused: setPaused,
        canCheckout: canInteract,
      });
      const unmount = mountPlatformPerkStore(controller);
      return {
        initialize: sdk => controller.initialize(sdk),
        refresh: () => controller.refresh(),
        markUnavailable: () => controller.markUnavailable(),
        dispose() {
          try { controller.dispose(); } finally { unmount(); }
        },
      };
    },
  });
}
export function reportYandexFrame() {
  beginYandexProfile();
  profile.frame();
}
