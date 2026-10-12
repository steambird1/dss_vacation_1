import math

def cvt(x):
    return round(x * (1 << 8), 0) / (1 << 8)

sinvals = [cvt(math.sin(i * math.pi / 180)) for i in range(90)]
cosvals = [cvt(math.cos(i * math.pi / 180)) for i in range(90)]

print(sinvals[30])
print(sinvals)