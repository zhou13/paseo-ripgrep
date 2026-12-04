import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { ScrollView, SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { caseLabels, caseModes, FILTER_LENGTH, preferences, shortcutSetting, type SearchPreferences } from "../shared/search.ts";

const switches = [
  { key: "wholeWord", label: "Match whole words" },
  { key: "regex", label: "Use regular expressions" },
  { key: "hidden", label: "Search hidden files" },
  { key: "respectIgnore", label: "Respect ignore rules", hint: "Use .gitignore, .ignore, and .rgignore." },
  { key: "follow", label: "Follow symbolic links", hint: "Search linked files and directories." },
] as const;

export function SearchSettings({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(preferences);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.surface0 }} contentContainerStyle={{ padding: layout.compact ? 14 : 22 }}>
      {settings.status === "ready"
        ? <PreferencesForm
          key={settings.revision}
          initial={settings.values}
          saving={settings.saving}
          onSave={(next) => { void settings.save(next, settings.revision); }}
          colors={theme.colors}
        />
        : settings.status === "loading" && <Text style={{ color: theme.colors.foregroundMuted }}>Loading search defaults…</Text>}
      {(settings.status === "error" || settings.status === "invalid") && <Text accessibilityRole="alert" selectable style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>}
      {settings.saveError && <Text accessibilityRole="alert" selectable style={{ color: theme.colors.statusDanger }}>{settings.saveError}</Text>}
    </ScrollView>
  );
}

function PreferencesForm({ initial, colors, saving, onSave }: {
  initial: SearchPreferences;
  colors: PluginSurfaceProps["theme"]["colors"];
  saving: boolean;
  onSave(next: SearchPreferences): void;
}) {
  const [draft, setDraft] = useState(initial);
  const shortcut = shortcutSetting.safeParse(draft.shortcut);
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  return (
    <SettingsSection title="Search defaults">
      <SettingsCard>
        <SettingsRow
          label="Search shortcut"
          hint="Mod means Command on macOS and Ctrl elsewhere. Clear the field to disable it."
          error={shortcut.success ? null : shortcut.error.issues[0]?.message}
        >
          <TextInput
            accessibilityLabel="Search shortcut"
            value={draft.shortcut}
            editable={!saving}
            onChangeText={(value) => setDraft({ ...draft, shortcut: value })}
            maxLength={64}
            autoCorrect={false}
            autoCapitalize="none"
            style={{ minWidth: 130, minHeight: 30, borderRadius: 5, backgroundColor: colors.surface1, color: colors.foreground, paddingHorizontal: 8 }}
          />
        </SettingsRow>
        <SettingsSelect label="Case matching" value={draft.caseMode} options={caseModes.map((value) => ({ value, label: caseLabels[value] }))} disabled={saving} onValueChange={(caseMode) => setDraft({ ...draft, caseMode })} />
        {switches.map(({ key, label, ...extra }) => <SettingsSwitch key={key} label={label} {...extra} value={draft[key]} disabled={saving} onValueChange={(value) => setDraft({ ...draft, [key]: value })} />)}
        {(["include", "exclude"] as const).map((key) => {
          const label = key === "include" ? "Files to include" : "Files to exclude";
          return <SettingsRow key={key} label={label} hint="Separate globs with commas.">
            <TextInput
              accessibilityLabel={label}
              value={draft[key]}
              editable={!saving}
              onChangeText={(value) => setDraft({ ...draft, [key]: value })}
              maxLength={FILTER_LENGTH}
              autoCorrect={false}
              autoCapitalize="none"
              style={{ minWidth: 130, minHeight: 30, borderRadius: 5, backgroundColor: colors.surface1, color: colors.foreground, paddingHorizontal: 8 }}
            />
          </SettingsRow>;
        })}
        <SettingsAction label="Apply search preferences" actionLabel={saving ? "Saving…" : "Save defaults"} disabled={saving || !changed || !shortcut.success} onPress={() => onSave(draft)} />
      </SettingsCard>
    </SettingsSection>
  );
}
