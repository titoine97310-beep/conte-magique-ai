import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export type BedtimeReminderSettings = {
  enabled: boolean;
  hour: number;
  minute: number;
};

const STORAGE_KEY = "contemagiqueia:bedtime-reminder:v1";
const NOTIFICATION_ID_KEY = "contemagiqueia:bedtime-reminder:notification-id";
const DEFAULT_SETTINGS: BedtimeReminderSettings = {
  enabled: false,
  hour: 19,
  minute: 30,
};

function validateSettings(value: BedtimeReminderSettings): BedtimeReminderSettings {
  if (
    !Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23 ||
    !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59
  ) {
    throw new Error("Heure de rappel invalide.");
  }
  return { enabled: Boolean(value.enabled), hour: value.hour, minute: value.minute };
}

export async function getBedtimeReminderSettings(): Promise<BedtimeReminderSettings> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(stored);
    return validateSettings({
      enabled: parsed.enabled === true,
      hour: parsed.hour,
      minute: parsed.minute,
    });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function cancelPreviousReminder(): Promise<void> {
  const id = await AsyncStorage.getItem(NOTIFICATION_ID_KEY);
  if (id) {
    await Notifications.cancelScheduledNotificationAsync(id);
    await AsyncStorage.removeItem(NOTIFICATION_ID_KEY);
  }
}

export async function saveBedtimeReminderSettings(
  settings: BedtimeReminderSettings
): Promise<BedtimeReminderSettings> {
  const next = validateSettings(settings);
  if (!next.enabled) {
    await cancelPreviousReminder();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("bedtime-reminder", {
      name: "Rappel de l'histoire du soir",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  let permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    permissions = await Notifications.requestPermissionsAsync();
  }
  if (!permissions.granted) {
    const disabled = { ...next, enabled: false };
    await cancelPreviousReminder();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(disabled));
    return disabled;
  }

  await cancelPreviousReminder();
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "🌙 L'histoire du soir",
      body: "C'est l'heure d'inventer une nouvelle aventure en famille avec ConteMagiqueIA !",
      sound: "default",
      ...(Platform.OS === "android" ? { channelId: "bedtime-reminder" } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: next.hour,
      minute: next.minute,
    },
  });
  await AsyncStorage.setItem(NOTIFICATION_ID_KEY, id);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
