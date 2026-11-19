import type { IconProp } from "@fortawesome/fontawesome-svg-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useResumeStore } from "@/stores/resume-store";
import { Icon } from "@/components/Icon";
import { faPlus, faTrash } from "@/lib/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AnimatedSectionChild } from "./AnimatedSectionChild";

interface LanguagesFormProps {
  indicatorIcon?: IconProp;
}

export function LanguagesForm({ indicatorIcon }: LanguagesFormProps = {}) {
  const languages = useResumeStore((s) => s.resume.languages);
  const addLanguage = useResumeStore((s) => s.addLanguage);
  const updateLanguage = useResumeStore((s) => s.updateLanguage);
  const removeLanguage = useResumeStore((s) => s.removeLanguage);

  return (
    <div className="space-y-1.5">
      {languages.map((lang, index) => (
        <AnimatedSectionChild
          index={index}
          key={lang.id}
          variant="plain"
          className="flex items-center gap-2"
        >
          <Input
            name="langName"
            autoComplete="off"
            value={lang.name}
            onChange={(e) => updateLanguage(lang.id, "name", e.target.value)}
            placeholder="Language"
            className="flex-1 min-w-0"
          />
          <Select
            value={lang.proficiency}
            onValueChange={(value) => {
              if (value) updateLanguage(lang.id, "proficiency", value);
            }}
          >
            <SelectTrigger
              indicatorIcon={indicatorIcon}
              className="h-10! sm:h-7! text-base sm:text-xs flex-1 min-w-0"
              aria-label="Proficiency level"
            >
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Native">Native</SelectItem>
              <SelectItem value="Fluent">Fluent</SelectItem>
              <SelectItem value="Advanced">Advanced</SelectItem>
              <SelectItem value="Intermediate">Intermediate</SelectItem>
              <SelectItem value="Basic">Basic</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => removeLanguage(lang.id)}
            aria-label={`Remove language ${index + 1}`}
          >
            <Icon icon={faTrash} className="h-3 w-3 text-rose-500" />
          </Button>
        </AnimatedSectionChild>
      ))}
      <Button
        variant="outline"
        size="sm"
        className="h-10 text-base sm:h-7 sm:text-xs w-full"
        onClick={addLanguage}
      >
        <Icon icon={faPlus} className="h-3 w-3 mr-1" aria-hidden="true" />
        Add Language
      </Button>
    </div>
  );
}
