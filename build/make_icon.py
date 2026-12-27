from PIL import Image, ImageDraw

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# خلفية متدرجة داخل مربع مدوّر
grad = Image.new('RGB', (S, S))
gd = ImageDraw.Draw(grad)
c1 = (206, 138, 74)
c2 = (128, 68, 26)
for y in range(S):
    t = y / (S - 1)
    gd.line([(0, y), (S, y)], fill=(
        int(c1[0] + (c2[0] - c1[0]) * t),
        int(c1[1] + (c2[1] - c1[1]) * t),
        int(c1[2] + (c2[2] - c1[2]) * t),
    ))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=190, fill=255)
img.paste(grad, (0, 0), mask)

W = (255, 250, 242, 255)
SH = (86, 52, 24, 60)

# وحدة علوية
d.rounded_rectangle([232, 196, 792, 430], radius=26, fill=W)
# سطح العمل
d.rounded_rectangle([206, 470, 818, 512], radius=16, fill=(246, 232, 214, 255))
# وحدة أرضية
d.rounded_rectangle([232, 520, 792, 800], radius=26, fill=W)
# خطوط الأبواب
d.line([(512, 540), (512, 780)], fill=(196, 158, 118, 255), width=14)
d.line([(512, 216), (512, 410)], fill=(196, 158, 118, 255), width=14)
# أكوال (مقابض)
d.rounded_rectangle([432, 340, 472, 356], radius=8, fill=(150, 96, 48, 255))
d.rounded_rectangle([552, 340, 592, 356], radius=8, fill=(150, 96, 48, 255))
d.rounded_rectangle([432, 660, 472, 676], radius=8, fill=(150, 96, 48, 255))
d.rounded_rectangle([552, 660, 592, 676], radius=8, fill=(150, 96, 48, 255))

img.save('build/icon.png')
img.resize((256, 256), Image.LANCZOS).save('build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('icons ok')
