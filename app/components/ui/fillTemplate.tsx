import React from 'react';

/**
 * A dictionary sentence with {placeholders} → React nodes, so each language puts a bold name (or a link)
 * where its grammar wants it:
 *
 *   fillTemplate(t.notifications.item.teamJoined, { actor: <b dir="auto">{name}</b>, team: <b dir="auto">{team}</b> })
 *
 * The text around the placeholders stays plain; a placeholder without a value stays as written.
 */
export function fillTemplate(template: string, values: Record<string, React.ReactNode>): React.ReactNode[] {
  return template
    .split(/(\{\w+\})/)
    .filter((part) => part !== '')
    .map((part, index) => {
      const key = /^\{(\w+)\}$/.exec(part)?.[1];
      return key !== undefined && key in values ? <React.Fragment key={index}>{values[key]}</React.Fragment> : part;
    });
}
