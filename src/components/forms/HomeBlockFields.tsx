'use client';

import type { CtaStyleToken, HomeBlock, HomeBlockType } from '@/features/cms/types';
import { MediaPickerField } from '@/components/admin/MediaPickerField';

type Field = {
  key: string;
  label: string;
  kind?: 'long' | 'style' | 'media';
};

type ItemList = {
  key: string;
  label: string;
  fields: Field[];
};

type BlockForm = {
  fields: Field[];
  list?: ItemList;
};

const ctaStyles: CtaStyleToken[] = ['primary', 'secondary', 'ghost'];
const iconHint = 'Icon name, such as bolt, search, security (see symbol-icon.tsx)';

/** What the page editor shows for each block. A field here must also be in types.ts and validators.ts. */
const blockForms: Record<HomeBlockType, BlockForm> = {
  hero: {
    fields: [
      { key: 'badge', label: 'Small label' },
      { key: 'titlePrimary', label: 'Title' },
      { key: 'titleAccent', label: 'Title, coloured part' },
      { key: 'description', label: 'Description', kind: 'long' },
      { key: 'primaryCtaLabel', label: 'First button text' },
      { key: 'primaryCtaHref', label: 'First button link' },
      { key: 'primaryCtaStyle', label: 'First button style', kind: 'style' },
      { key: 'secondaryCtaLabel', label: 'Second button text' },
      { key: 'secondaryCtaHref', label: 'Second button link' },
      { key: 'secondaryCtaStyle', label: 'Second button style', kind: 'style' },
      { key: 'mediaImage', label: 'Picture (empty shows a drawing of the editor)', kind: 'media' }
    ]
  },
  value_triplet: {
    fields: [],
    list: {
      key: 'items',
      label: 'Points',
      fields: [
        { key: 'icon', label: iconHint },
        { key: 'title', label: 'Title' },
        { key: 'text', label: 'Text', kind: 'long' }
      ]
    }
  },
  solutions_grid: {
    fields: [
      { key: 'heading', label: 'Heading' },
      { key: 'subheading', label: 'Subheading', kind: 'long' }
    ],
    list: {
      key: 'items',
      label: 'Cards',
      fields: [
        { key: 'icon', label: iconHint },
        { key: 'title', label: 'Title' },
        { key: 'text', label: 'Text', kind: 'long' },
        { key: 'ctaLabel', label: 'Link text' },
        { key: 'ctaHref', label: 'Link' }
      ]
    }
  },
  why_split: {
    fields: [
      { key: 'heading', label: 'Heading' },
      { key: 'description', label: 'Description', kind: 'long' },
      { key: 'mediaImage', label: 'Picture', kind: 'media' }
    ],
    list: {
      key: 'bullets',
      label: 'Points',
      fields: [
        { key: 'title', label: 'Title' },
        { key: 'text', label: 'Text', kind: 'long' }
      ]
    }
  },
  logo_cloud: {
    fields: [
      { key: 'heading', label: 'Heading' },
      { key: 'primaryCtaLabel', label: 'First button text' },
      { key: 'primaryCtaHref', label: 'First button link' },
      { key: 'secondaryCtaLabel', label: 'Second button text' },
      { key: 'secondaryCtaHref', label: 'Second button link' }
    ],
    list: { key: 'logos', label: 'Names', fields: [{ key: 'name', label: 'Name' }] }
  },
  primary_cta: {
    fields: [
      { key: 'heading', label: 'Heading' },
      { key: 'accentText', label: 'Heading, coloured part' },
      { key: 'description', label: 'Description', kind: 'long' },
      { key: 'ctaLabel', label: 'Button text' },
      { key: 'ctaHref', label: 'Button link' },
      { key: 'ctaStyle', label: 'Button style', kind: 'style' }
    ]
  }
};

type Row = Record<string, unknown> & { id: string };

type HomeBlockFieldsProps = {
  block: HomeBlock;
  /** Where the block sits in the page, as used in the validation messages. */
  path: string;
  errors: Record<string, string>;
  onChange: (patch: Partial<HomeBlock>) => void;
};

function FieldInput({ field, values, error, onChange }: {
  field: Field;
  values: Record<string, unknown>;
  error?: string;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const value = String(values[field.key] ?? '');
  if (field.kind === 'media') {
    return (
      <div style={{ gridColumn: '1 / -1' }}>
        <MediaPickerField
          label={field.label}
          value={value}
          onChange={(next) => onChange({ [field.key]: next })}
          altLabel="Picture alt text"
          altValue={String(values.mediaAlt ?? '')}
          onAltChange={(next) => onChange({ mediaAlt: next })}
        />
      </div>
    );
  }

  const input = { value, className: error ? 'admin-input-error' : '' };
  return (
    <label style={field.kind === 'long' ? { gridColumn: '1 / -1' } : undefined}>
      {field.label}
      {field.kind === 'long' ? (
        <textarea rows={3} {...input} onChange={(event) => onChange({ [field.key]: event.target.value })} />
      ) : field.kind === 'style' ? (
        <select {...input} onChange={(event) => onChange({ [field.key]: event.target.value })}>
          {ctaStyles.map((style) => (
            <option key={style} value={style}>
              {style}
            </option>
          ))}
        </select>
      ) : (
        <input {...input} onChange={(event) => onChange({ [field.key]: event.target.value })} />
      )}
      {error ? <span className="admin-error-text">{error}</span> : null}
    </label>
  );
}

export function HomeBlockFields({ block, path, errors, onChange }: HomeBlockFieldsProps) {
  const { fields, list } = blockForms[block.type];
  const values = block as unknown as Record<string, unknown>;
  const rows = list ? ((values[list.key] as Row[] | undefined) ?? []) : [];
  const setRows = (next: Row[]) => list && onChange({ [list.key]: next } as Partial<HomeBlock>);

  const addRow = () => {
    if (!list) return;
    const empty = Object.fromEntries(list.fields.map((field) => [field.key, '']));
    setRows([...rows, { ...empty, id: crypto.randomUUID() }]);
  };
  const moveUp = (index: number) => {
    const next = [...rows];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setRows(next);
  };

  return (
    <>
      {fields.length > 0 ? (
        <div className="admin-grid-2">
          {fields.map((field) => (
            <FieldInput
              key={field.key}
              field={field}
              values={values}
              error={errors[`${path}.${field.key}`]}
              onChange={(patch) => onChange(patch as Partial<HomeBlock>)}
            />
          ))}
        </div>
      ) : null}

      {list ? (
        <fieldset style={{ border: 0, padding: 0, margin: '16px 0 0', display: 'grid', gap: 16 }}>
          <legend style={{ fontWeight: 700 }}>{list.label}</legend>
          {rows.map((row, index) => (
            <div key={row.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              <div className="admin-inline-header">
                <strong>{index + 1}</strong>
                <div className="admin-actions">
                  <button type="button" disabled={index === 0} onClick={() => moveUp(index)}>
                    Up
                  </button>
                  <button type="button" onClick={() => setRows(rows.filter((item) => item.id !== row.id))}>
                    Remove
                  </button>
                </div>
              </div>
              <div className="admin-grid-2">
                {list.fields.map((field) => (
                  <FieldInput
                    key={field.key}
                    field={field}
                    values={row}
                    error={errors[`${path}.${list.key}.${index}.${field.key}`]}
                    onChange={(patch) => setRows(rows.map((item) => (item.id === row.id ? { ...item, ...patch } : item)))}
                  />
                ))}
              </div>
            </div>
          ))}
          <button type="button" className="cms-btn cms-btn-secondary" style={{ justifySelf: 'start' }} onClick={addRow}>
            Add to {list.label.toLowerCase()}
          </button>
        </fieldset>
      ) : null}
    </>
  );
}
