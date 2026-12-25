import { describe, expect, it } from 'vitest';
import { projectRequestSchema } from './project.schema.js';
import { isFiledUnder } from '../services/project-request.service.js';

const three = { contactName: 'Sara Ahmadi', phone: '09121234567', summary: 'An app for the orders of my shop' };

describe('a project request', () => {
  it('needs three answers and nothing else', () => {
    const parsed = projectRequestSchema.parse(three);
    expect(parsed).toMatchObject({ email: '', title: three.summary, budgetUnknown: true, projectType: 'OTHER' });
  });

  it('still refuses an answer that says nothing', () => {
    expect(projectRequestSchema.safeParse({ ...three, summary: 'app' }).success).toBe(false);
    expect(projectRequestSchema.safeParse({ ...three, contactName: '' }).success).toBe(false);
    expect(projectRequestSchema.safeParse({ ...three, email: 'not an email' }).success).toBe(false);
  });

  it('keeps a title that was given, and cuts one made from a long summary at a word', () => {
    expect(projectRequestSchema.parse({ ...three, title: 'Shop app' }).title).toBe('Shop app');
    const long = projectRequestSchema.parse({ ...three, summary: 'word '.repeat(60) }).title;
    expect(long.length).toBeLessThanOrEqual(81);
    expect(long).toMatch(/word…$/);
  });

  it('keeps a budget that was given', () => {
    const parsed = projectRequestSchema.parse({ ...three, budgetMin: '1000' });
    expect(parsed.budgetUnknown).toBe(false);
    expect(parsed.budgetMin).toBe(1000n);
  });
});

describe('who may answer a proposal', () => {
  const withEmail = { email: 'sara@example.com', phone: '09121234567' };
  const phoneOnly = { email: '', phone: '09121234567' };

  it('asks for the email when there is one, and does not take the phone instead', () => {
    expect(isFiledUnder(withEmail, ' Sara@Example.com ')).toBe(true);
    expect(isFiledUnder(withEmail, '09121234567')).toBe(false);
  });

  it('asks for the phone when there is no email', () => {
    expect(isFiledUnder(phoneOnly, '+98 912 123 4567')).toBe(true);
    expect(isFiledUnder(phoneOnly, '09121234568')).toBe(false);
    expect(isFiledUnder(phoneOnly, '')).toBe(false);
  });

  it('matches nothing once the contact details were erased', () => {
    expect(isFiledUnder({ email: '', phone: '' }, '')).toBe(false);
  });
});
