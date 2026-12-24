import { z } from 'zod';

const usernameSchema = z
  .string()
  .trim()
  .min(3, '用户名至少 3 个字符')
  .max(32, '用户名最多 32 个字符')
  .regex(/^[a-zA-Z0-9_]+$/, '用户名只能包含字母、数字和下划线');

const passwordSchema = z.string().min(8, '密码至少 8 个字符').max(128, '密码过长');

const optionalEmailCreate = z
  .union([z.string().trim().email('邮箱格式不正确'), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value ? value : null));

const optionalEmailPatch = z
  .union([z.string().trim().email('邮箱格式不正确'), z.literal(''), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    return value ? value : null;
  });

export const registerSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  nickname: z.string().trim().min(1).max(64).optional(),
  email: optionalEmailCreate,
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名').max(64),
  password: z.string().min(1, '请输入密码').max(128),
});

export const profileUpdateSchema = z.object({
  nickname: z.string().trim().min(1, '昵称不能为空').max(64),
  email: optionalEmailPatch,
});

export const passwordChangeSchema = z.object({
  oldPassword: z.string().min(1, '请输入当前密码').max(128),
  newPassword: passwordSchema,
});

export const endpointCreateSchema = z.object({
  name: z.string().trim().min(1, '名称不能为空').max(100),
  description: z.string().trim().max(500).optional().transform((v) => (v ? v : null)),
  expiresAt: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional()
    .transform((v) => (v ? new Date(v) : null)),
});

export const endpointUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  expiresAt: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional()
    .transform((v): Date | null | undefined => (typeof v === 'string' ? new Date(v) : v)),
});

const headerMapSchema = z.record(z.string().min(1), z.string());

export const ruleMatchSchema = z.object({
  method: z.string().trim().max(10).optional().transform((v) => (v ? v.toUpperCase() : undefined)),
  path: z.string().trim().max(512).optional().transform((v) => (v ? v : undefined)),
  pathPrefix: z.string().trim().max(512).optional().transform((v) => (v ? v : undefined)),
  query: z.record(z.string(), z.string()).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  bodyContains: z.string().max(2048).optional().transform((v) => (v ? v : undefined)),
});

export const ruleResponseSchema = z
  .object({
    status: z.number().int().min(200, '状态码范围 200-599').max(599).default(200),
    headers: headerMapSchema.default({}),
    body: z.string().max(65536, '响应体最多 64KB').default(''),
    delayMs: z.number().int().min(0).max(5000).default(0),
  })
  .superRefine((value, ctx) => {
    const entries = Object.entries(value.headers);
    if (entries.length > 30) {
      ctx.addIssue({ code: 'custom', message: '响应头最多 30 个', path: ['headers'] });
    }
    for (const [key, headerValue] of entries) {
      if (!/^[A-Za-z0-9-]+$/.test(key)) {
        ctx.addIssue({ code: 'custom', message: `响应头名称不合法：${key}`, path: ['headers'] });
      }
      if (/[\r\n]/.test(headerValue)) {
        ctx.addIssue({ code: 'custom', message: `响应头值不能包含换行：${key}`, path: ['headers'] });
      }
      const lowerKey = key.toLowerCase();
      if (
        lowerKey === 'content-length' ||
        lowerKey === 'transfer-encoding' ||
        lowerKey === 'set-cookie'
      ) {
        ctx.addIssue({ code: 'custom', message: `不允许自定义响应头：${key}`, path: ['headers'] });
      }
    }
  });

export const ruleCreateSchema = z.object({
  name: z.string().trim().min(1, '规则名称不能为空').max(120),
  priority: z.number().int().min(1).max(10000).default(100),
  enabled: z.boolean().default(true),
  match: ruleMatchSchema.default({
    method: undefined,
    path: undefined,
    pathPrefix: undefined,
    bodyContains: undefined,
  }),
  response: ruleResponseSchema,
});

// Explicit partial schema without .default() so Zod v4 does not overwrite omitted fields.
export const ruleUpdateSchema = z.object({
  name: z.string().trim().min(1, '规则名称不能为空').max(120).optional(),
  priority: z.number().int().min(1).max(10000).optional(),
  enabled: z.boolean().optional(),
  match: ruleMatchSchema.optional(),
  response: ruleResponseSchema.optional(),
});

export const replaySchema = z.object({
  targetUrl: z.string().trim().min(1, '请填写目标 URL').max(2048),
});

export const adminUserStatusSchema = z.object({
  status: z.enum(['active', 'disabled']),
});

export const adminUserCreateSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  nickname: z.string().trim().min(1).max(64).optional(),
  email: optionalEmailCreate,
  role: z.enum(['user', 'admin']).default('user'),
});

export const adminUserUpdateSchema = z.object({
  nickname: z.string().trim().min(1, '昵称不能为空').max(64).optional(),
  email: optionalEmailPatch,
  role: z.enum(['user', 'admin']).optional(),
});

export const selfAccountDeleteSchema = z.object({
  password: z.string().min(1, '请输入当前登录密码确认注销').max(128),
});

export const sessionSidSchema = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/);

export const hookQuerySchema = {
  page: z.string().optional(),
  pageSize: z.string().optional(),
  method: z.string().optional(),
  q: z.string().optional(),
};
