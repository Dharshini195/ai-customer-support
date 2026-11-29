import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import type { Entry } from "@/lib/types"

export function KnowledgeBasePage() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api<Entry[]>("/knowledge-base")
      .then((loadedEntries) => {
        setEntries(loadedEntries)
        if (loadedEntries.length > 0) {
          setSelectedId(loadedEntries[0].id)
          setTitle(loadedEntries[0].title)
          setContent(loadedEntries[0].content)
        }
      })
      .catch((loadError: unknown) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load knowledge base entries."
        )
      })
      .finally(() => setLoading(false))
  }, [])

  function selectEntry(entry: Entry) {
    setSelectedId(entry.id)
    setTitle(entry.title)
    setContent(entry.content)
    setError("")
    setSaved(false)
  }

  async function saveEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const selectedEntry = entries.find((entry) => entry.id === selectedId)
    if (!selectedEntry) {
      return
    }

    setSaving(true)
    setError("")
    setSaved(false)
    try {
      const updatedEntry = await api<Entry>(
        `/knowledge-base/${selectedEntry.id}`,
        {
          method: "PUT",
          body: JSON.stringify({ title, content }),
        }
      )
      setEntries((currentEntries) =>
        currentEntries.map((entry) =>
          entry.id === updatedEntry.id ? updatedEntry : entry
        )
      )
      setTitle(updatedEntry.title)
      setContent(updatedEntry.content)
      setSaved(true)
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save this entry."
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading entries...</p>
  }

  if (entries.length === 0 && !error) {
    return <p className="text-sm text-muted-foreground">No entries found.</p>
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h2 className="font-medium">Entries</h2>
        {entries.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => selectEntry(entry)}
            className={`rounded-md border p-3 text-left text-sm ${
              entry.id === selectedId
                ? "border-foreground"
                : "border-border hover:bg-muted"
            }`}
          >
            <span className="block text-xs text-muted-foreground">
              {entry.section}
            </span>
            <span>{entry.title}</span>
          </button>
        ))}
      </div>

      <form onSubmit={saveEntry} className="flex flex-col gap-4">
        {selectedId !== null && (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor="entry-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="entry-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="entry-content" className="text-sm font-medium">
                Content
              </label>
              <textarea
                id="entry-content"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                className="min-h-48 rounded-md border bg-background p-3 text-sm"
                required
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </>
        )}
        {saved && (
          <p role="status" className="text-sm text-muted-foreground">
            Changes saved.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
