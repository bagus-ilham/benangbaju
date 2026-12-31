'use client'

import React from 'react'
import { Button } from '@/shared/components/Button'
import { Modal } from '@/shared/components/Modal'
import {
  CADENCE_META,
  CALENDAR_CATEGORY_META,
  CATEGORY_META,
  type CalendarCategory,
  type TrackerCadence,
  type TrackerCategory,
  type TrackerPriority,
} from '@/modules/erp/tracker-utils'

const CADENCES: TrackerCadence[] = ['daily', 'weekly', 'monthly', 'yearly']
const CATEGORIES = Object.keys(CATEGORY_META) as TrackerCategory[]
const CAL_CATEGORIES = Object.keys(CALENDAR_CATEGORY_META) as CalendarCategory[]

interface CalendarEventModalProps {
  isOpen: boolean
  editingEventId: string | null
  evDate: string
  evEndDate: string
  evTitle: string
  evCategory: CalendarCategory
  evPic: string
  evNotes: string
  isPending: boolean
  onChangeDate: (v: string) => void
  onChangeEndDate: (v: string) => void
  onChangeTitle: (v: string) => void
  onChangeCategory: (v: CalendarCategory) => void
  onChangePic: (v: string) => void
  onChangeNotes: (v: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function CalendarEventModal({
  isOpen,
  editingEventId,
  evDate,
  evEndDate,
  evTitle,
  evCategory,
  evPic,
  evNotes,
  isPending,
  onChangeDate,
  onChangeEndDate,
  onChangeTitle,
  onChangeCategory,
  onChangePic,
  onChangeNotes,
  onClose,
  onSubmit,
}: CalendarEventModalProps): React.JSX.Element {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingEventId ? 'Edit Jadwal Kalender' : 'Tambah Jadwal Kalender 2027'}
      size="lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-neutral-500">
          Otomatis tampil di Kalender &amp; masuk ke Checklist Harian pada tanggal tersebut!
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={evDate}
                onChange={(e) => onChangeDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Kategori Jadwal
              </label>
              <select
                value={evCategory}
                onChange={(e) => onChangeCategory(e.target.value as CalendarCategory)}
                className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
              >
                {CAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CALENDAR_CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Nama Jadwal / Agenda
            </label>
            <input
              type="text"
              required
              value={evTitle}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder="cth: Photoshoot Koleksi Raya / Upload Produk Baru / Bazar PVJ"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">PIC / Tim</label>
              <input
                type="text"
                value={evPic}
                onChange={(e) => onChangePic(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Tgl Selesai (Opsional)
              </label>
              <input
                type="date"
                value={evEndDate}
                onChange={(e) => onChangeEndDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Detail / Checklist Singkat
            </label>
            <textarea
              rows={2}
              value={evNotes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder="cth: Siapkan 8 SKU hero, steamer, backdrop cream, model jam 09.00..."
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="cta" size="sm" isLoading={isPending}>
              {editingEventId ? 'Simpan Perubahan' : 'Simpan ke Kalender'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}

interface RoutineTaskModalProps {
  isOpen: boolean
  editingTaskId: string | null
  newCadence: TrackerCadence
  newCategory: TrackerCategory
  newTitle: string
  newGuide: string
  newPic: string
  newTarget: string
  newUnit: string
  newPriority: TrackerPriority
  isPending: boolean
  onChangeCadence: (v: TrackerCadence) => void
  onChangeCategory: (v: TrackerCategory) => void
  onChangeTitle: (v: string) => void
  onChangeGuide: (v: string) => void
  onChangePic: (v: string) => void
  onChangeTarget: (v: string) => void
  onChangeUnit: (v: string) => void
  onChangePriority: (v: TrackerPriority) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function RoutineTaskModal({
  isOpen,
  editingTaskId,
  newCadence,
  newCategory,
  newTitle,
  newGuide,
  newPic,
  newTarget,
  newUnit,
  newPriority,
  isPending,
  onChangeCadence,
  onChangeCategory,
  onChangeTitle,
  onChangeGuide,
  onChangePic,
  onChangeTarget,
  onChangeUnit,
  onChangePriority,
  onClose,
  onSubmit,
}: RoutineTaskModalProps): React.JSX.Element {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTaskId ? 'Edit Tugas Rutin' : 'Tambah Tugas Rutin / Target Baru'}
      size="lg"
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Periode Rutin
            </label>
            <select
              value={newCadence}
              onChange={(e) => onChangeCadence(e.target.value as TrackerCadence)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
            >
              {CADENCES.map((c) => (
                <option key={c} value={c}>
                  {CADENCE_META[c].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Kategori</label>
            <select
              value={newCategory}
              onChange={(e) => onChangeCategory(e.target.value as TrackerCategory)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
            Nama Tugas / KPI
          </label>
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="cth: Cek Stok Warna Best Seller Tiap Senin"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
            Panduan Eksekusi / Standar Kualitas
          </label>
          <textarea
            rows={2}
            value={newGuide}
            onChange={(e) => onChangeGuide(e.target.value)}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Target Angka
            </label>
            <input
              type="number"
              step="0.5"
              min={0.5}
              value={newTarget}
              onChange={(e) => onChangeTarget(e.target.value)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Satuan</label>
            <input
              type="text"
              value={newUnit}
              onChange={(e) => onChangeUnit(e.target.value)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Prioritas</label>
            <select
              value={newPriority}
              onChange={(e) => onChangePriority(e.target.value as TrackerPriority)}
              className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
            >
              <option value="critical">Wajib (Kritis)</option>
              <option value="high">Tinggi</option>
              <option value="normal">Normal</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
            PIC / Penanggung Jawab
          </label>
          <input
            type="text"
            value={newPic}
            onChange={(e) => onChangePic(e.target.value)}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="cta" size="sm" isLoading={isPending}>
            {editingTaskId ? 'Simpan Perubahan' : 'Simpan Tugas Rutin'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
